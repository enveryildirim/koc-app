import { bankItemsByIds, bankPracticeCandidates, similarForItems } from "@/modules/question-bank/server";
import { sectionResponses } from "../domain";
import { choosePracticeQuestions } from "../practice";
import { bankUsage } from "./for-bank";
import { examReport } from "./results";

/**
 * Yanlış yapılan soruların havuzdaki aynı / benzer soruları (öğretmen isteyince; öğrenciye kendiliğinden gitmez).
 * Öğretmen önerilerden seçer, seçtikleriyle çalışma kağıdı hazırlar (deneme kurma ekranı).
 *
 * Yalnızca havuzdan kurulmuş denemelerde çalışır: hangi kitapçıkta hangi sorunun hangi havuz sorusu olduğu `sections[].items`
 * ve kitapçık eşlemesinden (orderFor) bilinir. Boş bırakılan soru da yanlış sayılır.
 * Adaylar: onaylı, arşivde olmayan, bu denemede kullanılmamış sorular. Seçilen öğrencilerin sınıfının daha önce gördüğü
 * sorular elenmez, işaretlenir.
 *
 * scope: resultId (tek öğrenci) ya da classId (bir sınıf); ikisi de yoksa denemeye giren herkes.
 */
export async function practiceSuggestions(ownerId: string, examId: string, scope: { resultId?: string; classId?: string; outcomeId?: string } = {}) {
  const report = await examReport(ownerId, examId);
  if (!report) return null;
  const { secs, exam } = report;
  const fromBank = secs.some((s) => (s.items?.length ?? 0) === s.count && s.count > 0);
  const rows = report.rows.filter((r) => (scope.resultId ? r.id === scope.resultId : scope.classId ? r.classId === scope.classId : true));
  const base = { exam: { id: exam.id, name: exam.name, courseId: exam.courseId }, fromBank, students: rows.length,
    student: scope.resultId ? (rows[0]?.name ?? null) : null, quick: [] as string[] };
  if (!fromBank || !rows.length) return { ...base, items: [] };

  // Havuz sorusu → yanlış yapan öğrenciler, denemedeki yeri (A kitapçığına göre)
  const wrong = new Map<string, { students: Set<string>; section: string; no: number; outcomeId?: string }>();
  let offset = 0;
  for (const s of secs) {
    const items = s.items ?? [];
    if (items.length === s.count) {
      for (const r of rows) {
        for (const rAnswer of sectionResponses(s, r.booklet || "A", r.answers, offset)) {
          const index = rAnswer.canonicalIndex;
          if (index === undefined || (rAnswer.status !== "blank" && rAnswer.status !== "wrong")) continue;
          const outcomeId = s.outcomeIds?.[index] ?? undefined;
          if (scope.outcomeId && scope.outcomeId !== outcomeId) continue;
          const id = items[index];
          const w = wrong.get(id) ?? { students: new Set<string>(), section: s.name, no: index + 1, outcomeId };
          w.students.add(r.studentId);
          wrong.set(id, w);
        }
      }
    }
    offset += s.count;
  }
  if (!wrong.size) return { ...base, items: [] };

  const inExam = new Set(secs.flatMap((s) => s.items ?? []));
  const ids = [...wrong.keys()];
  const [similar, own, usage] = await Promise.all([similarForItems(ownerId, ids, 10), bankItemsByIds(ownerId, ids), bankUsage(ownerId)]);
  const ownById = new Map(own.map((q) => [q.id, q]));
  const classes = new Set(rows.map((r) => r.classId));
  const items = [...wrong]
    .map(([id, w]) => {
      const q = ownById.get(id);
      const candidates = (similar.get(id) ?? [])
        .filter((c) => !c.pending && !c.archived && !inExam.has(c.id))
        .map((c) => {
          const u = usage.usage[c.id];
          return { ...c, uses: u?.uses.length ?? 0, seen: !!u?.classIds.some((x) => classes.has(x)) };
        });
      return {
        id,
        section: w.section,
        no: w.no,
        wrong: w.students.size,
        type: q?.type ?? "",
        content: q?.content ?? null,
        hasImage: q?.hasImage ?? false,
        answer: q?.answer ?? "",
        topic: q?.topic ?? "",
        candidates,
      };
    })
    .sort((a, b) => b.wrong - a.wrong || a.section.localeCompare(b.section, "tr") || a.no - b.no);
  if (!scope.resultId) return { ...base, items };
  const candidates = new Map<string, { outcomeId?: string; subject: string; grade: string; topic: string }>();
  const keyOf = (row: { outcomeId?: string | null; subject: string; grade: string; topic: string }) =>
    row.outcomeId ? `outcome:${row.outcomeId}` : JSON.stringify([row.subject, row.grade, row.topic]);
  for (const [id, wrongRow] of wrong) {
    const q = ownById.get(id);
    const outcomeId = wrongRow.outcomeId ?? q?.curriculumTopicId ?? undefined;
    if (!outcomeId && !(q?.subject && q.grade && q.topic)) continue;
    const scope = { outcomeId, subject: q?.subject ?? "", grade: q?.grade ?? "", topic: q?.topic ?? "" };
    candidates.set(keyOf(scope), scope);
  }
  const duplicates = new Set([...similar.values()].flatMap((hits) => hits.flatMap((hit) => hit.kind === "same" ? [hit.id] : [])));
  const byTopic = new Map([...candidates.keys()].map((key) => [key, [] as { id: string; uses: number; seen: boolean }[]]));
  for (const row of await bankPracticeCandidates(ownerId, [...candidates.values()])) {
    if (inExam.has(row.id) || duplicates.has(row.id)) continue;
    const group = byTopic.get(keyOf({ ...row, outcomeId: row.curriculumTopicId })) ?? byTopic.get(keyOf(row));
    const history = usage.usage[row.id];
    group?.push({ id: row.id, uses: history?.uses.length ?? 0, seen: !!history?.classIds.some((id) => classes.has(id)) });
  }
  return { ...base, items, quick: choosePracticeQuestions([...byTopic.values()]) };
}

export type PracticeSuggestions = NonNullable<Awaited<ReturnType<typeof practiceSuggestions>>>;
