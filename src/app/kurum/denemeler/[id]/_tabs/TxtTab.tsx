import { choicesFor, parseReaderFormat } from "@/modules/exams";
import { listExams } from "@/modules/exams/server";
import TxtImport from "@/modules/exams/ui/TxtImport";
import { studentsForReading } from "./studentMap";
import type { Exam } from "./types";

export default async function TxtTab({ ownerId, id, exam }: { ownerId: string; id: string; exam: Exam }) {
  const { map } = await studentsForReading(ownerId, exam.targetStudentId);
  return (
    <TxtImport
      examId={id}
      sections={exam.secs.map((s) => ({ name: s.name, count: s.count }))}
      format={parseReaderFormat(exam.readerFormat, exam.secs)}
      saved={!!exam.readerFormat}
      others={(await listExams(ownerId))
        .filter((e) => e.id !== id && e.readerFormat)
        .map((e) => ({ id: e.id, name: e.name, format: parseReaderFormat(e.readerFormat, e.secs) }))}
      booklets={exam.letters}
      choices={choicesFor(exam.type)}
      students={map}
    />
  );
}
