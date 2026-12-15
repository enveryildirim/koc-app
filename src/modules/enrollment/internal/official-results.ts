import { createHash } from "node:crypto";
import { cleanCode, foldName } from "@/modules/catalog";
import { prisma } from "@/shared/db";
import { conflict, invalid, notFound, tooLarge } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { fullName } from "../names";
import { OFFICIAL_RESULT_HEADERS, OFFICIAL_RESULT_SHEET, parseOfficialScore } from "../official-results";
import { normStudentNo } from "../studentInput";
import { readWorkbookSheet } from "./workbook";
import type { Prisma } from "@prisma/client";

const MB = 1024 * 1024;
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const pairKey = (studentId: string, subjectId: string) => `${studentId}/${subjectId}`;

const Scope = z.object({
  academicYearId: field.id("Eğitim yılını seçin."),
  term: field.int(1, 3, "Kayıt dönemini seçin."),
});

/** Kayıt döneminin dönem dersleri ve varsa resmî sonuçları (Excel şablonu ve elle giriş için). */
async function scopeCourses(ownerId: string, academicYearId: string, term: number, db: Prisma.TransactionClient = prisma) {
  const year = await db.academicYear.findFirst({ where: { id: academicYearId, ownerId }, select: { id: true, year: true } });
  if (!year) throw notFound("Eğitim yılı bulunamadı.");
  const [courses, results] = await Promise.all([
    db.studentPeriodCourse.findMany({
      where: { academicYearId, term, student: { ownerId }, subject: { ownerId } },
      select: {
        studentId: true, subjectId: true, sourceCode: true,
        student: { select: { studentNo: true, firstName: true, lastName: true } },
        subject: { select: { code: true, name: true } },
      },
    }),
    db.officialExamResult.findMany({
      where: { academicYearId, term, student: { ownerId } },
      select: { studentId: true, subjectId: true, score: true },
    }),
  ]);
  const scores = new Map(results.map((r) => [pairKey(r.studentId, r.subjectId), r.score]));
  const rows = courses.map((c) => ({
    studentId: c.studentId, subjectId: c.subjectId, studentNo: c.student.studentNo, studentName: fullName(c.student),
    code: c.sourceCode || c.subject.code, catalogCode: c.subject.code, subjectName: c.subject.name,
    score: scores.has(pairKey(c.studentId, c.subjectId)) ? scores.get(pairKey(c.studentId, c.subjectId)) ?? null : undefined,
  }));
  rows.sort((a, b) => a.studentName.localeCompare(b.studentName, "tr") || a.code.localeCompare(b.code, "tr"));
  return { year: year.year, rows };
}

/** Excel şablonu satırları: dönemin her öğrenci–dersi, girilmiş puan ya da "G" ile. */
export async function officialResultTemplate(ownerId: string, academicYearId: string, term: number) {
  const { rows } = await scopeCourses(ownerId, academicYearId, term);
  return rows.map((r) => [r.studentNo, r.studentName, r.code, r.subjectName, r.score === undefined ? "" : r.score === null ? "G" : r.score]);
}

const headers = {
  studentNo: [OFFICIAL_RESULT_HEADERS.studentNo, "Öğrenci Numarası", "Kurum Öğrenci No"],
  studentName: [OFFICIAL_RESULT_HEADERS.studentName, "Adı Soyadı"],
  code: [OFFICIAL_RESULT_HEADERS.code],
  score: [OFFICIAL_RESULT_HEADERS.score, "Sınav Puanı", "Not"],
};

export async function readOfficialResultWorkbook(bytes: Buffer) {
  const matrix = await readWorkbookSheet(bytes, [OFFICIAL_RESULT_SHEET], `“${OFFICIAL_RESULT_SHEET}” sekmesi bulunamadı. Excel şablonunu kullanın.`);
  if (matrix.length < 2) throw invalid("Dosyada sonuç satırı yok.");
  const columns = matrix[0].map((cell) => foldName(String(cell ?? "")));
  const col = (keys: string[]) => columns.findIndex((name) => keys.some((key) => foldName(key) === name));
  const index = Object.fromEntries(Object.entries(headers).map(([key, keys]) => [key, col(keys)])) as Record<keyof typeof headers, number>;
  if (index.studentNo < 0 || index.code < 0 || index.score < 0) throw invalid("Öğrenci No, Ders Kodu ve Puan sütunları gerekli.");
  return matrix.slice(1).flatMap((cells, i) => {
    if (cells.every((cell) => cell === null || cell === "")) return [];
    const value = (key: keyof typeof headers) => (index[key] < 0 ? "" : String(cells[index[key]] ?? "").trim());
    return [{ row: i + 2, no: value("studentNo"), name: value("studentName"), code: value("code"), score: parseOfficialScore(cells[index.score]) }];
  });
}

type Issue = { row: number; message: string; blocking: boolean };
type Change = { row: number; studentId: string; subjectId: string; student: string; code: string; subject: string; before: number | null | undefined; after: number | null; action: "add" | "update" | "same" };

async function buildPreview(ownerId: string, scope: z.output<typeof Scope>, file: Awaited<ReturnType<typeof readOfficialResultWorkbook>>, db: Prisma.TransactionClient) {
  const { rows } = await scopeCourses(ownerId, scope.academicYearId, scope.term, db);
  const byStudent = new Map<string, typeof rows>();
  for (const r of rows) {
    const key = normStudentNo(r.studentNo);
    byStudent.set(key, [...(byStudent.get(key) ?? []), r]);
  }
  const issues: Issue[] = [];
  const issue = (row: number, message: string, blocking = false) => issues.push({ row, message, blocking });
  const changes: Change[] = [];
  const seen = new Map<string, { row: number; score: number | null }>();
  let skipped = 0;
  for (const line of file) {
    if (line.score === undefined) { skipped++; continue; }
    if (Number.isNaN(line.score)) { issue(line.row, "Puan 0–100 arasında bir sayı ya da “G” (girmedi) olmalı.", true); continue; }
    if (!line.no || !line.code) { issue(line.row, "Öğrenci No ve Ders Kodu gerekli; satır atlanır."); continue; }
    const courses = byStudent.get(normStudentNo(line.no));
    if (!courses) { issue(line.row, `Öğrenci No ${line.no} bu dönemin ders listesinde yok; satır atlanır.`); continue; }
    const code = cleanCode(line.code);
    const course = courses.find((c) => cleanCode(c.code) === code) ?? courses.find((c) => cleanCode(c.catalogCode) === code);
    if (!course) { issue(line.row, `${courses[0].studentName} bu dönem ${line.code} kodlu dersi almıyor; satır atlanır.`); continue; }
    const key = pairKey(course.studentId, course.subjectId);
    const dupe = seen.get(key);
    if (dupe) {
      if (dupe.score === line.score) issue(line.row, `Yinelenen satır (${dupe.row}). Bir kez kaydedilir.`);
      else issue(line.row, `Aynı öğrenci ve ders için ${dupe.row}. satırda başka puan var.`, true);
      continue;
    }
    seen.set(key, { row: line.row, score: line.score });
    const action = course.score === undefined ? "add" : course.score === line.score ? "same" : "update";
    changes.push({ row: line.row, studentId: course.studentId, subjectId: course.subjectId, student: course.studentName, code: course.code, subject: course.subjectName, before: course.score, after: line.score, action });
  }
  const pending = changes.filter((c) => c.action !== "same").map((c) => ({ studentId: c.studentId, subjectId: c.subjectId, score: c.after }));
  const counts = { add: 0, update: 0, same: 0 };
  for (const c of changes) counts[c.action]++;
  const ready = !issues.some((i) => i.blocking) && changes.length > 0;
  const approval = ready ? digest([ownerId, scope.academicYearId, scope.term, rows.map((r) => [r.studentId, r.subjectId, r.score ?? "-"]), pending]) : null;
  return { pending, preview: { counts, changes, issues, skipped, approval } };
}

/** Form: file (.xlsx) ve options = { academicYearId, term, approval? }. Onaysız çağrı önizler, onaylı çağrı kaydeder. */
export async function importOfficialResults(ownerId: string, form: FormData) {
  const upload = form.get("file");
  if (!(upload instanceof File)) throw invalid("Excel dosyası seçin.");
  if (upload.size > 5 * MB) throw tooLarge("Excel dosyası en fazla 5 MB olabilir.");
  let raw: unknown;
  try { raw = JSON.parse(String(form.get("options") ?? "")); } catch { throw invalid("Aktarım seçenekleri geçersiz."); }
  const input = parse(Scope.extend({ approval: z.string().optional() }), raw);
  const file = await readOfficialResultWorkbook(Buffer.from(await upload.arrayBuffer()));
  return prisma.$transaction(async (tx) => {
    const { preview, pending } = await buildPreview(ownerId, input, file, tx);
    if (!input.approval) return { ...preview, saved: false };
    if (input.approval !== preview.approval) {
      if (preview.approval && !pending.length) return { ...preview, saved: true };
      throw conflict("Sonuçlar ya da dönem dersleri değişti. Dosyayı yeniden önizleyin.");
    }
    const { academicYearId, term } = input;
    for (const { studentId, subjectId, score } of pending) {
      await tx.officialExamResult.upsert({
        where: { academicYearId_term_studentId_subjectId: { academicYearId, term, studentId, subjectId } },
        create: { academicYearId, term, studentId, subjectId, score },
        update: { score },
      });
    }
    return { ...preview, saved: true };
  }, { timeout: 30_000 });
}

const ManualInput = Scope.extend({
  studentId: field.id("Öğrenciyi seçin."),
  subjectId: field.id("Dersi seçin."),
  /** Sayı: puan; null: girmedi; "clear": sonucu sil. */
  score: z.union([z.literal("clear"), z.null(), field.int(0, 100, "Puan 0–100 arasında olmalı.")]),
});

/** Tek bir sonucu elle girer ya da siler; öğrencinin o dönem o dersi alması gerekir. */
export async function setOfficialResult(ownerId: string, input: unknown) {
  const { academicYearId, term, studentId, subjectId, score } = parse(ManualInput, input);
  const course = await prisma.studentPeriodCourse.findFirst({
    where: { academicYearId, term, studentId, subjectId, student: { ownerId }, academicYear: { ownerId } },
    select: { studentId: true },
  });
  if (!course) throw notFound("Öğrenci bu dönem bu dersi almıyor.");
  const where = { academicYearId_term_studentId_subjectId: { academicYearId, term, studentId, subjectId } };
  if (score === "clear") {
    await prisma.officialExamResult.deleteMany({ where: { academicYearId, term, studentId, subjectId } });
    return { score: undefined };
  }
  await prisma.officialExamResult.upsert({ where, create: { academicYearId, term, studentId, subjectId, score }, update: { score } });
  return { score };
}

/** Kayıt döneminin sonuçları: öğrenci → ders → puan (null: girmedi). Sonuç girilmemiş ders haritada yok. */
export async function officialResultsFor(ownerId: string, academicYearId: string, term: number) {
  const rows = await prisma.officialExamResult.findMany({
    where: { academicYearId, term, student: { ownerId }, academicYear: { ownerId } },
    select: { studentId: true, subjectId: true, score: true },
  });
  const map = new Map<string, Map<string, number | null>>();
  for (const r of rows) {
    if (!map.has(r.studentId)) map.set(r.studentId, new Map());
    map.get(r.studentId)?.set(r.subjectId, r.score);
  }
  return map;
}

/** Öğrencinin bütün dönemlerdeki sonuçları; anahtar "<eğitim yılı id>:<dönem>:<ders id>". */
export async function studentOfficialResults(ownerId: string, studentId: string) {
  const rows = await prisma.officialExamResult.findMany({
    where: { studentId, student: { ownerId }, academicYear: { ownerId } },
    select: { academicYearId: true, term: true, subjectId: true, score: true },
  });
  return new Map(rows.map((r) => [`${r.academicYearId}:${r.term}:${r.subjectId}`, r.score]));
}
