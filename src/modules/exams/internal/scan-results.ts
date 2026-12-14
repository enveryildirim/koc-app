import { createHash } from "node:crypto";
import { listStudents } from "@/modules/enrollment/server";
import { prisma } from "@/shared/db";
import { invalid } from "@/shared/errors";
import { decodeFormCode } from "@/shared/omr/form-code";
import { scanNumber, type ScanOutcome } from "@/shared/omr/session";
import { parse, z } from "@/shared/validation";
import { choicesFor, normNo } from "../domain";
import { examScanCode } from "../form-code";
import { getExam } from "./exams";
import { examResultData, marksToAnswers } from "./results";

export const ScanBatch = z.object({
  sheets: z.array(z.object({
    key: z.string().min(1).max(80),
    studentNo: z.string().max(40),
    paperStudentNo: z.string().max(40).optional(),
    paperCode: z.string().min(1).max(40).optional(),
    booklet: z.string().max(4),
    answers: z.array(z.array(z.number().int().min(0).max(4)).max(5)).max(180),
    replace: z.string().max(60).optional(),
  })).min(1).max(5000).refine((sheets) => new Set(sheets.map((sheet) => sheet.key)).size === sheets.length, "Form anahtarları benzersiz olmalı."),
});

const resultFields = { id: true, studentId: true, booklet: true, answers: true, source: true } as const;

function resultVersion(result: { id: string; booklet: string; answers: string; source: string }) {
  return createHash("sha256").update(JSON.stringify([result.id, result.booklet, result.answers, result.source])).digest("base64url");
}

/** Öğretmenin onaylayacağı mevcut sonuç sürümleri. Sonuç değişirse eski onay geçersiz olur. */
export async function scanResultVersions(ownerId: string, examId: string) {
  const rows = await prisma.examResult.findMany({
    where: { examId, exam: { ownerId }, student: { ownerId } },
    select: { ...resultFields, student: { select: { studentNo: true } } },
  });
  return Object.fromEntries(rows.map((row) => [normNo(row.student.studentNo), resultVersion(row)]));
}

export async function saveScannedResults(ownerId: string, examId: string, input: unknown) {
  const { sheets } = parse(ScanBatch, input);
  return prisma.$transaction(async (tx) => {
    const exam = await getExam(ownerId, examId, tx);
    if (exam.purpose === "WORKSHEET") throw invalid("Çalışma kâğıdına deneme sonucu girilemez.");
    const expectedCode = examScanCode(exam);
    const wrongForms = new Set(sheets.filter((sheet) => (
      sheet.paperCode !== undefined && decodeFormCode(sheet.paperCode)?.examCode !== expectedCode
    )).map((sheet) => sheet.key));
    const students = await listStudents(ownerId, exam.targetStudentId ? { ids: [exam.targetStudentId] } : {}, "number", tx);
    const byNo = new Map<string, string | null>();
    for (const student of students) {
      const no = normNo(student.studentNo);
      byNo.set(no, byNo.has(no) ? null : student.id);
    }
    const counts = new Map<string, number>();
    for (const sheet of sheets) {
      if (wrongForms.has(sheet.key)) continue;
      const id = byNo.get(scanNumber(sheet.studentNo));
      if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const current = new Map((await tx.examResult.findMany({ where: { examId }, select: resultFields })).map((row) => [row.studentId, row]));
    const total = exam.secs.reduce((sum, section) => sum + section.count, 0);
    const choices = choicesFor(exam.type);
    const outcomes: ScanOutcome[] = [];
    for (const sheet of sheets) {
      const { key, booklet } = sheet;
      if (wrongForms.has(key)) {
        outcomes.push({ key, status: "form" }); continue;
      }
      const studentId = byNo.get(scanNumber(sheet.studentNo));
      if (!studentId || (sheet.paperStudentNo && scanNumber(sheet.paperStudentNo) !== scanNumber(sheet.studentNo))) {
        outcomes.push({ key, status: "student" }); continue;
      }
      if ((counts.get(studentId) ?? 0) > 1) { outcomes.push({ key, status: "duplicate" }); continue; }
      if (!(exam.letters as string[]).includes(booklet)) { outcomes.push({ key, status: "booklet" }); continue; }
      if (sheet.answers.length !== total || sheet.answers.some((marks) => new Set(marks).size !== marks.length || marks.some((mark) => mark >= choices))) {
        outcomes.push({ key, status: "answers" });
        continue;
      }
      const previous = current.get(studentId);
      const version = previous && resultVersion(previous);
      const answers = marksToAnswers(sheet.answers);
      // Yanıtı kaybolan aynı tarama isteği, mevcut kaydı ikinci kez değiştirmeden tamamlanabilir.
      if (previous && version && previous.source === "OMR" && previous.booklet === booklet && previous.answers === answers) {
        outcomes.push({ key, status: "saved", version });
        continue;
      }
      if (version && version !== sheet.replace) { outcomes.push({ key, status: "existing", version }); continue; }
      const data = examResultData(exam, answers, booklet, "OMR");
      const saved = previous
        ? await tx.examResult.update({ where: { id: previous.id }, data, select: resultFields })
        : await tx.examResult.create({ data: { examId, studentId, ...data }, select: resultFields });
      outcomes.push({ key, status: "saved", version: resultVersion(saved) });
    }
    return { outcomes };
  }, { timeout: 30_000 });
}
