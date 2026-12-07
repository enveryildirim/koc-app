import { ymd } from "@/shared/date";
import { choicesFor } from "@/modules/exams";
import { curriculumTopicNames } from "@/modules/curriculum/server";
import KeyEditor from "@/modules/exams/ui/KeyEditor";
import type { Exam } from "./types";

/* ------------------------------ Cevap anahtarı ------------------------------ */
export default async function KeyTab({ ownerId, id, exam }: { ownerId: string; id: string; exam: Exam }) {
  return (
    <KeyEditor
      examId={id}
      type={exam.type}
      scoring={exam.scoringResolved}
      initial={{ name: exam.name, date: ymd(exam.date), booklets: exam.letters.length, wrongPer: exam.wrongPer, sections: exam.secs }}
      choices={choicesFor(exam.type)}
      hasResults={exam.resultCount > 0}
      topicSuggestions={await curriculumTopicNames(ownerId)}
    />
  );
}
