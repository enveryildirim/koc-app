import { parseSections, topicStats } from "@/modules/exams";

type Attempt = { id: string; studentId: string; answers: string; booklet: string; exam: { id: string; date: Date; sections: string } };
type Measure = { examId: string; resultId: string; date: Date; correct: number; total: number; canPractice: boolean };

/** Her kazanımın son iki ayrı denemesini karşılaştır. Kitapçık eşlemesi olmayan ölçümler hesap dışıdır. */
export function repeatedOutcomeNeeds(attempts: Attempt[]) {
  const sections = new Map<string, ReturnType<typeof parseSections>>();
  const byOutcome = new Map<string, { studentId: string; outcomeId: string; measures: Measure[] }>();
  const newest = [...attempts].sort((a, b) => b.exam.date.getTime() - a.exam.date.getTime() || b.id.localeCompare(a.id));
  for (const attempt of newest) {
    const exam = attempt.exam;
    let layout = sections.get(exam.id);
    if (!layout) {
      layout = parseSections(exam.sections);
      sections.set(exam.id, layout);
    }
    const totals = new Map<string, { total: number; correct: number }>();
    for (const row of topicStats(layout, [attempt], { byOutcome: true })) {
      if (!row.outcomeId || !row.total) continue;
      const previous = totals.get(row.outcomeId);
      totals.set(row.outcomeId, { total: row.total + (previous?.total ?? 0), correct: row.correct + (previous?.correct ?? 0) });
    }
    for (const [outcomeId, total] of totals) {
      const key = JSON.stringify([attempt.studentId, outcomeId]);
      const needs = byOutcome.get(key) ?? { studentId: attempt.studentId, outcomeId, measures: [] };
      if (needs.measures.length >= 2 || needs.measures.some((measure) => measure.examId === exam.id)) continue;
      needs.measures.push({ ...total, examId: exam.id, resultId: attempt.id, date: exam.date,
        canPractice: layout.some((section) => section.items?.length === section.count && section.outcomeIds?.includes(outcomeId)) });
      byOutcome.set(key, needs);
    }
  }
  return [...byOutcome.values()].filter(({ measures }) => measures.length === 2 && measures.every((measure) => measure.correct * 2 < measure.total));
}
