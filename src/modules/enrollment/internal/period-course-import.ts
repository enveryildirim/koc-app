import { createHash } from "node:crypto";
import { strFromU8, unzipSync } from "fflate";
import readExcel from "read-excel-file/node";
import { cleanCode, foldName } from "@/modules/catalog";
import { listSubjects } from "@/modules/catalog/server";
import { prisma } from "@/shared/db";
import { AppError, conflict, invalid, notFound, tooLarge } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { fullName } from "../names";
import { normStudentNo } from "../studentInput";
import type { Prisma } from "@prisma/client";

const MB = 1024 * 1024;
const mapping = z.record(z.string().regex(/^\d{1,5}$/), z.string()).default({});
const ImportInput = z.object({
  academicYearId: field.id("Eğitim yılını seçin."),
  term: field.int(1, 3, "Kayıt dönemini seçin."),
  students: mapping,
  subjects: mapping,
  replace: z.boolean().default(false),
  approval: z.string().optional(),
});
const numberKey = (s: string) => /^\d+$/.test(s) ? normStudentNo(s) : s;
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

function optionalNumber(cell: string) {
  if (!cell) return null;
  if (!/^\d{1,3}$/.test(cell)) return NaN;
  return Number(cell);
}

const headers = {
  studentNo: ["Öğrenci No", "Öğrenci Numarası", "Kurum Öğrenci No"],
  identity: ["T.C.", "T.C. Kimlik No"],
  studentName: ["Ad Soyad", "Adı Soyadı"],
  code: ["Ders Kodu"],
  subjectName: ["Ders Adı"],
  category: ["Kategori"],
  credit: ["Kredi"],
  session: ["Oturum"],
  coursePeriod: ["Ders Dönemi"],
};

export async function readPeriodCourseWorkbook(bytes: Buffer) {
  let matrix;
  try {
    let expanded = 0;
    const sheets = unzipSync(bytes, { filter: ({ name, originalSize }) => {
      expanded += originalSize;
      if (expanded > 20 * MB) throw tooLarge("Excel içeriği çok büyük.");
      return /^xl\/worksheets\/[^/]+\.xml$/.test(name);
    } });
    // Küçük XML dosyaları boş alanı çok büyük bildirirse Excel okuyucusu o alanı bellekte açar.
    for (const sheet of Object.values(sheets)) {
      const xml = strFromU8(sheet);
      const references = xml.matchAll(/<(?:[\w.-]+:)?(?:dimension|c)\b[^>]*\s(?:ref|r)=["'](?:[A-Z]+[0-9]+:)?([A-Z]+)([0-9]+)["']/g);
      for (const [, letters, row] of references) {
        const column = [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0);
        if (Number(row) > 10001 || column > 256) throw tooLarge("Excel sekmesi en fazla 10.000 veri satırı ve 256 sütun içerebilir.");
      }
    }
    matrix = await readExcel(bytes, { sheet: "Detaylı Liste" });
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw invalid('“Detaylı Liste” sekmesi olan bir .xlsx dosyası seçin.');
  }
  if (matrix.length < 2 || matrix.length > 10001) throw invalid("Dosyada 1–10.000 ders satırı olmalı.");
  const columns = matrix[0].map((cell) => foldName(String(cell ?? "")));
  const col = (keys: string[]) => columns.findIndex((name) => keys.some((key) => foldName(key) === name));
  const index = Object.fromEntries(Object.entries(headers).map(([key, keys]) => [key, col(keys)])) as Record<keyof typeof headers, number>;
  if ([index.studentName, index.code, index.subjectName].some((i) => i < 0)) throw invalid("Ad Soyad, Ders Kodu ve Ders Adı sütunları gerekli.");
  const students = new Map<string, { row: number; name: string; no: string }>();
  const subjects = new Map<string, { row: number; code: string; name: string }>();
  const rows = matrix.slice(1).flatMap((cells, i) => {
    if (cells.every((cell) => cell === null || cell === "")) return [];
    const value = (key: keyof typeof headers) => String(cells[index[key]] ?? "").trim();
    const row = i + 2;
    const name = value("studentName");
    const no = value("studentNo");
    const identity = value("identity");
    const code = value("code");
    const sourceName = value("subjectName");
    const credit = optionalNumber(value("credit"));
    const coursePeriod = optionalNumber(value("coursePeriod"));
    const category = value("category");
    const session = value("session");
    if (!name || !code || !sourceName || [name, code, sourceName, no, category, session].some((v) => v.length > 200) ||
      Number.isNaN(credit) || Number.isNaN(coursePeriod)) throw invalid(`Excel satırı ${row}: öğrenci, ders veya sayısal bilgiler geçersiz.`);
    // T.C. sütunu yalnızca dosya içindeki satırları gruplar. Kurum numarası olarak kullanılmaz.
    const studentKey = no ? `no:${numberKey(no)}` : identity ? `source:${identity}` : `name:${foldName(name)}`;
    const subjectKey = JSON.stringify([code, foldName(sourceName)]);
    const student = students.get(studentKey) ?? { row, name, no };
    const subject = subjects.get(subjectKey) ?? { row, code, name: sourceName };
    students.set(studentKey, student);
    subjects.set(subjectKey, subject);
    return [{ row, studentRow: student.row, subjectRow: subject.row, sourceCode: code, sourceName, credit, coursePeriod, category, session }];
  });
  if (!rows.length) throw invalid("Dosyada ders satırı yok.");
  return { students: [...students.values()], subjects: [...subjects.values()], rows };
}

type Stored = Omit<Prisma.StudentPeriodCourseCreateManyInput, "academicYearId" | "term">;
type Change = { row: number | null; student: string; subject: string; code: string; action: "add" | "update" | "same" | "remove"; credit: number | null };
const rowKey = (row: Pick<Stored, "subjectId" | "studentId">) => `${row.studentId}/${row.subjectId}`;
const fields = (row: Stored) => [row.sourceCode, row.sourceName, row.credit, row.coursePeriod, row.category, row.session];

async function buildPreview(ownerId: string, input: z.output<typeof ImportInput>, file: Awaited<ReturnType<typeof readPeriodCourseWorkbook>>, db: Prisma.TransactionClient) {
  const { academicYearId, term } = input;
  const year = await db.academicYear.findFirst({ where: { id: academicYearId, ownerId }, select: { id: true } });
  if (!year) throw notFound("Eğitim yılı bulunamadı.");
  const [students, subjects, previous] = await Promise.all([
    db.student.findMany({ where: { ownerId }, select: { id: true, firstName: true, lastName: true, studentNo: true }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { id: "asc" }] }),
    listSubjects(ownerId, db),
    db.studentPeriodCourse.findMany({
      where: { academicYearId, term, student: { ownerId }, subject: { ownerId } },
      orderBy: [{ studentId: "asc" }, { subjectId: "asc" }],
    }),
  ]);
  const issues: { row: number; message: string; blocking: boolean }[] = [];
  const issue = (row: number, message: string, blocking = true) => issues.push({ row, message, blocking });
  function proposed<T extends { id: string }>(rows: T[]) {
    return rows.length === 1 ? rows[0].id : "";
  }
  const studentMatches = file.students.map((row) => {
    const choices = row.no ? students.filter((s) => numberKey(s.studentNo) === numberKey(row.no))
      : students.filter((s) => foldName(fullName(s)) === foldName(row.name));
    const selected = input.students[row.row] ?? proposed(choices);
    const candidate = students.find((s) => s.id === selected);
    if (!candidate) issue(row.row, "Öğrenciyi eşleştirin.");
    return { ...row, id: candidate?.id ?? "", byName: !input.students[row.row] && !row.no && !!candidate };
  });
  const codeCount = new Map<string, number>();
  for (const row of file.subjects) {
    const code = cleanCode(row.code);
    codeCount.set(code, (codeCount.get(code) ?? 0) + 1);
  }
  const subjectMatches = file.subjects.map((row) => {
    const code = cleanCode(row.code);
    const selected = input.subjects[row.row] ?? (code && codeCount.get(code) === 1 ? proposed(subjects.filter((s) => s.code === code)) : "");
    const candidate = subjects.find((s) => s.id === selected);
    if (!candidate) issue(row.row, "Dersi katalogdan eşleştirin.");
    else if (!input.subjects[row.row] && foldName(candidate.name) !== foldName(row.name)) {
      issue(row.row, `Kodla eşleşen katalog dersi “${candidate.name}”. Kaynak ders adı “${row.name}”.`, false);
    }
    return { ...row, id: candidate?.id ?? "" };
  });
  const studentByRow = new Map(studentMatches.map((row) => [row.row, row]));
  const subjectByRow = new Map(subjectMatches.map((row) => [row.row, row]));
  const old = new Map(previous.map((row) => [rowKey(row), row]));
  const seen = new Map<string, { row: number; data: Stored }>();
  const credits = new Map<string, { row: number; credit: number }>();
  const changes: Change[] = [];
  const pending: Stored[] = [];
  for (const { row, studentRow, subjectRow, ...value } of file.rows) {
    if (value.credit !== null) {
      const base = credits.get(value.sourceCode);
      if (base && base.credit !== value.credit) issue(row, `Ders kodu ${value.sourceCode} için ${base.row}. satırda ${base.credit}, bu satırda ${value.credit} kredi var. Kaynak değer korunur.`, false);
      if (!base) credits.set(value.sourceCode, { row, credit: value.credit });
    }
    const student = studentByRow.get(studentRow);
    const subject = subjectByRow.get(subjectRow);
    if (!student?.id || !subject?.id) continue;
    const data = { ...value, studentId: student.id, subjectId: subject.id };
    const key = rowKey(data);
    const dupe = seen.get(key);
    if (dupe) {
      const same = digest(fields(dupe.data)) === digest(fields(data));
      issue(row, same ? `Yinelenen ders satırı (${dupe.row}). Bir kez kaydedilir.` : `Aynı öğrenci ve ders için ${dupe.row}. satırla çakışan değerler var.`, !same);
      continue;
    }
    seen.set(key, { row, data });
    const stored = old.get(key);
    const action = !stored ? "add" : digest(fields(data)) === digest(fields(stored)) ? "same" : "update";
    if (action !== "same") pending.push(data);
    changes.push({ row, student: student.name, subject: subject.name, code: subject.code, action, credit: data.credit });
  }
  const studentNames = new Map(students.map((s) => [s.id, fullName(s)]));
  const removals = input.replace ? previous.filter((row) => !seen.has(rowKey(row))) : [];
  for (const row of removals) changes.push({
    row: null, student: studentNames.get(row.studentId) ?? "", subject: row.sourceName, code: row.sourceCode,
    action: "remove", credit: row.credit,
  });
  const ready = !issues.some((item) => item.blocking) && seen.size > 0;
  const approval = ready ? digest([ownerId, academicYearId, term, input.replace, previous, [...seen.values()]]) : null;
  const counts = { add: 0, update: 0, same: 0, remove: 0 };
  for (const change of changes) counts[change.action]++;
  return {
    pending, removals,
    preview: { counts, changes, issues, approval, studentMatches, subjectMatches, students: students.map((s) => ({ id: s.id, name: fullName(s), studentNo: s.studentNo })), subjects },
  };
}

export async function importPeriodCourses(ownerId: string, form: FormData) {
  const upload = form.get("file");
  if (!(upload instanceof File)) throw invalid("Excel dosyası seçin.");
  if (upload.size > 5 * MB) throw tooLarge("Excel dosyası en fazla 5 MB olabilir.");
  let raw: unknown;
  try { raw = JSON.parse(String(form.get("options") ?? "")); } catch { throw invalid("Aktarım seçenekleri geçersiz."); }
  const input = parse(ImportInput, raw);
  const file = await readPeriodCourseWorkbook(Buffer.from(await upload.arrayBuffer()));
  return prisma.$transaction(async (tx) => {
    const { preview, pending, removals } = await buildPreview(ownerId, input, file, tx);
    if (!input.approval) return { ...preview, saved: false };
    if (input.approval !== preview.approval) {
      if (preview.approval && !pending.length && !removals.length) return { ...preview, saved: true };
      throw conflict("Dönem kayıtları veya eşleştirmeler değişti. Dosyayı yeniden önizleyin.");
    }
    const { academicYearId, term } = input;
    for (const data of pending) {
      const { studentId, subjectId, ...value } = data;
      await tx.studentPeriodCourse.upsert({
        where: { academicYearId_term_studentId_subjectId: { academicYearId, term, studentId, subjectId } },
        create: { academicYearId, term, ...data },
        update: value,
      });
    }
    for (const { studentId, subjectId } of removals) await tx.studentPeriodCourse.delete({
      where: { academicYearId_term_studentId_subjectId: { academicYearId, term, studentId, subjectId } },
    });
    return { ...preview, saved: true };
  }, { timeout: 30_000 });
}
