import { createHash } from "node:crypto";
import type { FormVersion } from "@/shared/omr/layout";
import { examFormSpec } from "./omr";
import { choicesFor, orderFor, type ExamSection } from "./domain";

/** Hangi sınav ve soru düzeninin basıldığını tanımlar. Puan ve cevap anahtarı düzenlemeleri kodu değiştirmez. */
export function examScanCode(exam: { id: string; type: string; secs: ExamSection[]; letters: readonly string[] }) {
  const sections = exam.secs.map((section) => [
    section.name,
    section.count,
    section.items ?? [],
    exam.letters.slice(1).map((letter) => orderFor(section, letter) ?? []),
  ]);
  return createHash("sha256")
    .update(JSON.stringify([exam.id, choicesFor(exam.type), exam.letters, sections]))
    .digest("base64url")
    .slice(0, 16);
}

/** Aynı düzeni alan iki öğrencinin kişisel formları da ayrı ayrı doğrulanır. */
export function periodExamScanCode(id: string, studentId: string, type: string, secs: ExamSection[]) {
  return examScanCode({ id: `${id}/${studentId}`, type, secs, letters: ["A"] });
}

export function periodExamFormSpec(
  exam: { id: string; name: string; type: string },
  student: { studentId: string; studentName: string; studentNo: string; assigned: ExamSection[] },
  version: FormVersion,
) {
  const spec = examFormSpec(exam.name, exam.type, student.assigned, ["A"], {
    personal: { name: student.studentName, studentNo: student.studentNo, className: "" },
    examCode: periodExamScanCode(exam.id, student.studentId, exam.type, student.assigned),
  });
  return { ...spec, version, continuousNumbers: true };
}
