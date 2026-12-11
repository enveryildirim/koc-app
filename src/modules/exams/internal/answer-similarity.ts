import { bankItemsByIds } from "@/modules/question-bank/server";
import { analyzeAnswerSimilarity } from "../answer-similarity";
import { bookletCount, bookletLetters, choicesFor } from "../domain";
import type { ExamReport } from "./results";

export async function examAnswerSimilarity(ownerId: string, report: ExamReport, filters: {
  classId: string;
  studentResultId?: string;
  page: number;
}) {
  const choiceCount = choicesFor(report.exam.type);
  const itemIds = [...new Set(report.secs.flatMap((section) => section.items ?? []).filter(Boolean))];
  const bankItems = await bankItemsByIds(ownerId, itemIds);
  const questionOptions = new Map(bankItems.map((item) => [item.id,
    item.type === "MC" ? Math.min(choiceCount, item.content?.options?.length || choiceCount) : 0,
  ]));
  return analyzeAnswerSimilarity({
    sections: report.secs,
    booklets: bookletLetters(bookletCount(report.exam)),
    choiceCount,
    results: report.rows,
    questionOptions,
    scope: filters.classId ? new Set(report.rows.filter((row) => row.classId === filters.classId).map((row) => row.id)) : undefined,
    studentResultId: filters.studentResultId,
    page: filters.page,
  });
}
