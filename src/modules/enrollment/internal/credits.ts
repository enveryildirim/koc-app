import { createHash } from "node:crypto";
import { foldName } from "@/modules/catalog";
import { prisma } from "@/shared/db";
import { conflict, invalid, notFound, tooLarge } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { fullName } from "../names";
import { OFFICIAL_PASS_SCORE, PRIOR_CREDIT_HEADERS, PRIOR_CREDIT_MAX, PRIOR_CREDIT_SHEET } from "../official-results";
import { normStudentNo } from "../studentInput";
import { readWorkbookSheet } from "./workbook";

const MB = 1024 * 1024;
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const credit = z.union([z.null(), field.int(0, PRIOR_CREDIT_MAX, `Önceki kredi 0–${PRIOR_CREDIT_MAX} arasında olmalı.`)]);

/** Öğrencinin önceki kredisini yazar ya da (null) siler. body: { studentId, priorCredit } */
export async function setPriorCredit(ownerId: string, input: unknown) {
  const { studentId, priorCredit } = parse(z.object({ studentId: field.id("Öğrenci seçin."), priorCredit: credit }), input);
  const { count } = await prisma.student.updateMany({ where: { id: studentId, ownerId }, data: { priorCredit } });
  if (!count) throw notFound("Öğrenci bulunamadı.");
  return { priorCredit };
}

/** Önceki kredi şablonu: dönemlik dersi olan öğrenciler (yoksa bütün öğrenciler), girilmiş değerle. */
export async function priorCreditTemplate(ownerId: string) {
  const withCourses = await prisma.student.findMany({ where: { ownerId, periodCourses: { some: {} } }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }] });
  const students = withCourses.length ? withCourses : await prisma.student.findMany({ where: { ownerId }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }] });
  return students.map((s) => [s.studentNo, fullName(s), s.priorCredit ?? ""]);
}

function parseCredit(cell: unknown) {
  const text = String(cell ?? "").trim();
  if (!text) return undefined;
  const n = Number(text);
  return Number.isInteger(n) && n >= 0 && n <= PRIOR_CREDIT_MAX ? n : NaN;
}

/** Form: file (.xlsx) ve options = { approval? }. Onaysız çağrı önizler, onaylı çağrı kaydeder. Kredisi boş satır atlanır. */
export async function importPriorCredits(ownerId: string, form: FormData) {
  const upload = form.get("file");
  if (!(upload instanceof File)) throw invalid("Excel dosyası seçin.");
  if (upload.size > 5 * MB) throw tooLarge("Excel dosyası en fazla 5 MB olabilir.");
  let raw: unknown;
  try { raw = JSON.parse(String(form.get("options") ?? "{}")); } catch { throw invalid("Aktarım seçenekleri geçersiz."); }
  const { approval } = parse(z.object({ approval: z.string().optional() }), raw);
  const matrix = await readWorkbookSheet(Buffer.from(await upload.arrayBuffer()), [PRIOR_CREDIT_SHEET], `“${PRIOR_CREDIT_SHEET}” sekmesi bulunamadı. Excel şablonunu kullanın.`);
  if (matrix.length < 2) throw invalid("Dosyada öğrenci satırı yok.");
  const columns = matrix[0].map((cell) => foldName(String(cell ?? "")));
  const noCol = columns.indexOf(foldName(PRIOR_CREDIT_HEADERS.studentNo));
  const creditCol = columns.indexOf(foldName(PRIOR_CREDIT_HEADERS.credit));
  if (noCol < 0 || creditCol < 0) throw invalid("Öğrenci No ve Önceki Kredi sütunları gerekli.");

  return prisma.$transaction(async (tx) => {
    const students = await tx.student.findMany({ where: { ownerId }, select: { id: true, studentNo: true, firstName: true, lastName: true, priorCredit: true } });
    const byNo = new Map(students.map((s) => [normStudentNo(s.studentNo), s]));
    const issues: { row: number; message: string; blocking: boolean }[] = [];
    const changes: { row: number; studentId: string; student: string; before: number | null; after: number; action: "add" | "update" | "same" }[] = [];
    const seen = new Map<string, { row: number; value: number }>();
    let skipped = 0;
    matrix.slice(1).forEach((cells, i) => {
      const row = i + 2;
      if (cells.every((cell) => cell === null || cell === "")) return;
      const value = parseCredit(cells[creditCol]);
      if (value === undefined) { skipped++; return; }
      if (Number.isNaN(value)) { issues.push({ row, message: `Önceki kredi 0–${PRIOR_CREDIT_MAX} arasında tam sayı olmalı.`, blocking: true }); return; }
      const no = String(cells[noCol] ?? "").trim();
      const student = no ? byNo.get(normStudentNo(no)) : undefined;
      if (!student) { issues.push({ row, message: `Öğrenci No ${no || "(boş)"} kurumda yok; satır atlanır.`, blocking: false }); return; }
      const dupe = seen.get(student.id);
      if (dupe) {
        issues.push({ row, message: dupe.value === value ? `Yinelenen satır (${dupe.row}).` : `Aynı öğrenci için ${dupe.row}. satırda başka kredi var.`, blocking: dupe.value !== value });
        return;
      }
      seen.set(student.id, { row, value });
      const action = student.priorCredit === null ? "add" : student.priorCredit === value ? "same" : "update";
      changes.push({ row, studentId: student.id, student: fullName(student), before: student.priorCredit, after: value, action });
    });
    const counts = { add: 0, update: 0, same: 0 };
    for (const c of changes) counts[c.action]++;
    const pending = changes.filter((c) => c.action !== "same");
    const ready = !issues.some((i) => i.blocking) && changes.length > 0;
    const expected = ready ? digest([ownerId, changes.map((c) => [c.studentId, c.before, c.after])]) : null;
    const preview = { counts, changes: changes.map((c) => ({ row: c.row, student: c.student, before: c.before, after: c.after, action: c.action })), issues, skipped, approval: expected };
    if (!approval) return { ...preview, saved: false };
    if (approval !== expected) {
      if (expected && !pending.length) return { ...preview, saved: true };
      throw conflict("Öğrenci kredileri değişti. Dosyayı yeniden önizleyin.");
    }
    for (const c of pending) await tx.student.update({ where: { id: c.studentId }, data: { priorCredit: c.after } });
    return { ...preview, saved: true };
  });
}

/**
 * Kredi hesabının girdisi: öğrencinin önceki kredisi ve bütün dönemlerdeki dönem dersleri (kredi, resmî sonuç).
 * `official`: puan, null girmedi, undefined sonuç yok. Dönem dersi olmayan öğrenci listede yok.
 */
export async function creditRecords(ownerId: string, studentIds?: string[]) {
  const where = { ownerId, ...(studentIds ? { id: { in: studentIds } } : {}), periodCourses: { some: {} } };
  const students = await prisma.student.findMany({
    where,
    select: {
      id: true, studentNo: true, firstName: true, lastName: true, priorCredit: true,
      periodCourses: {
        where: { academicYear: { ownerId }, subject: { ownerId } },
        select: {
          academicYearId: true, term: true, subjectId: true, sourceCode: true, credit: true,
          academicYear: { select: { year: true } }, subject: { select: { name: true, code: true } },
        },
      },
      officialResults: { where: { academicYear: { ownerId } }, select: { academicYearId: true, term: true, subjectId: true, score: true } },
    },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
  });
  return students.map((s) => {
    const results = new Map(s.officialResults.map((r) => [`${r.academicYearId}:${r.term}:${r.subjectId}`, r.score]));
    return {
      id: s.id, name: fullName(s), studentNo: s.studentNo, priorCredit: s.priorCredit,
      courses: s.periodCourses.map((c) => {
        const key = `${c.academicYearId}:${c.term}:${c.subjectId}`;
        return {
          scope: `${c.academicYearId}:${c.term}`, year: c.academicYear.year, term: c.term, subjectId: c.subjectId,
          code: c.sourceCode || c.subject.code, name: c.subject.name, credit: c.credit,
          official: results.has(key) ? results.get(key) ?? null : undefined,
        };
      }),
    };
  });
}

export type CreditRecord = Awaited<ReturnType<typeof creditRecords>>[number];

/**
 * Öğrencilerin bu sistemde kayıtlı resmî sonuçlarla kazandığı kredi (kredi özetindeki `earnedHere` kuralı: dönem dersi
 * kaydı olan ve o dönemin resmî sonucu geçen ders bir kez sayılır; kredi o dönemin kaydından, yoksa dersin başka
 * kaydından). AÖL toplam kredisinden önceki krediyi bulmak için (toplam = önceki + burada kazanılan).
 */
export async function earnedCreditsHere(db: Pick<typeof prisma, "studentPeriodCourse" | "officialExamResult">, ownerId: string, studentIds: string[]) {
  const [courses, results] = await Promise.all([
    db.studentPeriodCourse.findMany({ where: { studentId: { in: studentIds }, student: { ownerId } }, select: { studentId: true, academicYearId: true, term: true, subjectId: true, credit: true } }),
    db.officialExamResult.findMany({ where: { studentId: { in: studentIds }, student: { ownerId }, score: { gte: OFFICIAL_PASS_SCORE } }, select: { studentId: true, academicYearId: true, term: true, subjectId: true } }),
  ]);
  const passed = new Set(results.map((r) => `${r.studentId}:${r.academicYearId}:${r.term}:${r.subjectId}`));
  const known = new Map<string, number>();
  for (const c of courses) if (c.credit !== null && !known.has(`${c.studentId}:${c.subjectId}`)) known.set(`${c.studentId}:${c.subjectId}`, c.credit);
  const counted = new Set<string>();
  const earned = new Map(studentIds.map((id) => [id, 0]));
  for (const c of courses) {
    const subject = `${c.studentId}:${c.subjectId}`;
    if (counted.has(subject) || !passed.has(`${c.studentId}:${c.academicYearId}:${c.term}:${c.subjectId}`)) continue;
    counted.add(subject);
    earned.set(c.studentId, (earned.get(c.studentId) ?? 0) + (c.credit ?? known.get(subject) ?? 0));
  }
  return earned;
}
