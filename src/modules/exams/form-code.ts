import { createHash } from "node:crypto";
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
