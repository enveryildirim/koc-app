import { curriculumOutcomes } from "@/modules/curriculum/server";
import { bankItemsByIds, similarForItems, topicCandidatesForItems } from "@/modules/question-bank/server";
import { sectionResponses } from "../domain";
import { groupPracticeItems, rankPracticeCandidates, type PracticeMatchKind } from "../practice";
import { bankUsage } from "./for-bank";
import { examReport } from "./results";

/** Aday sayısının üst sınırı (soru ve konu grubu başına). */
const CANDIDATE_LIMIT = 30;

export type PracticeCandidate = {
  id: string;
  match: PracticeMatchKind;
  stem: string;
  options?: string[];
  answer: string;
  type: string;
  subject: string;
  topic: string;
  grade: string;
  levelId: string | null;
  difficulty: number;
  hasImage: boolean;
  cut: boolean;
  uses: number;
  seen: boolean;
  optionCount: number;
};

/**
 * Yanlış yapılan soruların havuzdaki benzerleri, aynı kazanım ve aynı konu soruları (öğretmen isteyince; öğrenciye kendiliğinden gitmez).
 * Öğretmen yanlış yapılan sorunun kendisini ve / ya da önerileri seçer; çalışma kağıdı, deneme ya da ikisini birden oluşturur.
 *
 * Yalnızca havuzdan kurulmuş denemelerde çalışır: hangi kitapçıkta hangi sorunun hangi havuz sorusu olduğu `sections[].items`
 * ve kitapçık eşlemesinden bilinir. Boş bırakılan soru da yanlış sayılır.
 * Adaylar: onaylı, arşivde olmayan, geri çekilmemiş, bu denemede kullanılmamış sorular. Seçilen öğrencilerin sınıfının daha önce
 * gördüğü sorular elenmez, işaretlenir ve sıranın sonuna atılır.
 *
 * scope: resultId (tek öğrenci) ya da classId (bir sınıf); ikisi de yoksa denemeye giren herkes.
 */
export async function practiceSuggestions(ownerId: string, examId: string, scope: { resultId?: string; classId?: string } = {}) {
  const report = await examReport(ownerId, examId);
  if (!report) return null;
  const { secs, exam } = report;
  const fromBank = secs.some((s) => (s.items?.length ?? 0) === s.count && s.count > 0);
  const rows = report.rows.filter((r) => (scope.resultId ? r.id === scope.resultId : scope.classId ? r.classId === scope.classId : true));
  const base = { exam: { id: exam.id, name: exam.name, courseId: exam.courseId }, fromBank, students: rows.length, student: scope.resultId ? (rows[0]?.name ?? null) : null };
  if (!fromBank || !rows.length) return { ...base, items: [], groups: [] };

  // Havuz sorusu → yanlış yapan öğrenciler, denemedeki yeri (A kitapçığına göre)
  const wrong = new Map<string, { students: Set<string>; section: string; no: number }>();
  let offset = 0;
  for (const s of secs) {
    const items = s.items ?? [];
    if (items.length === s.count) {
      for (const r of rows) {
        for (const rAnswer of sectionResponses(s, r.booklet || "A", r.answers, offset)) {
          const index = rAnswer.canonicalIndex;
          if (index === undefined || (rAnswer.status !== "blank" && rAnswer.status !== "wrong")) continue;
          const id = items[index];
          const w = wrong.get(id) ?? { students: new Set<string>(), section: s.name, no: offset + index + 1 };
          w.students.add(r.studentId);
          wrong.set(id, w);
        }
      }
    }
    offset += s.count;
  }
  if (!wrong.size) return { ...base, items: [], groups: [] };

  const inExam = new Set(secs.flatMap((s) => s.items ?? []));
  const ids = [...wrong.keys()];
  const [similar, own, usage, outcomes] = await Promise.all([
    similarForItems(ownerId, ids, 10),
    bankItemsByIds(ownerId, ids),
    bankUsage(ownerId),
    curriculumOutcomes(ownerId),
  ]);
  const ownById = new Map(own.map((q) => [q.id, q]));
  const outcomeById = new Map(outcomes.map((o) => [o.id, o]));
  const seeds = own.map((q) => ({
    id: q.id,
    subjectId: q.subjectId,
    subject: q.subject,
    curriculumTopicId: q.curriculumTopicId,
    topic: q.topic,
  }));
  const similarIds = [...new Set([...similar.values()].flat().filter((c) => !c.pending && !c.archived && !inExam.has(c.id)).map((c) => c.id))];
  const [topicCandidates, similarMeta] = await Promise.all([
    topicCandidatesForItems(ownerId, seeds, [...inExam]),
    similarIds.length ? bankItemsByIds(ownerId, similarIds) : Promise.resolve([]),
  ]);
  const similarMetaById = new Map(similarMeta.map((q) => [q.id, q]));

  const classes = new Set(rows.map((r) => r.classId));
  const usageOf = (id: string) => {
    const u = usage.usage[id];
    return { uses: u?.uses.length ?? 0, seen: !!u?.classIds.some((x) => classes.has(x)) };
  };

  const items = [...wrong]
    .map(([id, w]) => {
      const q = ownById.get(id);
      const fromSim: PracticeCandidate[] = (similar.get(id) ?? [])
        .filter((c) => !c.pending && !c.archived && !inExam.has(c.id))
        .map((c) => {
          const meta = similarMetaById.get(c.id);
          return {
            id: c.id,
            match: c.kind,
            stem: c.stem,
            options: c.options,
            answer: c.answer,
            type: c.type,
            subject: c.subject,
            topic: c.topic,
            grade: meta?.grade ?? c.grade,
            levelId: meta?.levelId ?? null,
            difficulty: meta?.difficulty ?? 2,
            hasImage: c.hasImage,
            cut: c.cut,
            optionCount: c.options?.length ?? 0,
            ...usageOf(c.id),
          };
        });
      const fromTopic: PracticeCandidate[] = (topicCandidates.get(id) ?? []).map((c) => ({
        id: c.id,
        match: c.match,
        stem: c.stem,
        options: c.options,
        answer: c.answer,
        type: c.type,
        subject: c.subject,
        topic: c.topic,
        grade: c.grade,
        levelId: c.levelId,
        difficulty: c.difficulty,
        hasImage: c.hasImage,
        cut: c.cut,
        optionCount: c.options?.length ?? 0,
        ...usageOf(c.id),
      }));
      const target = { levelId: q?.levelId ?? null, grade: q?.grade ?? "", difficulty: q?.difficulty ?? 2 };
      const candidates = rankPracticeCandidates([...fromSim, ...fromTopic], target, CANDIDATE_LIMIT);
      const topic = (q?.curriculumTopicId ? outcomeById.get(q.curriculumTopicId)?.topic : "") || q?.topic || "";
      return {
        id,
        section: w.section,
        no: w.no,
        wrong: w.students.size,
        subject: q?.subject ?? w.section,
        grade: q?.grade ?? "",
        levelId: q?.levelId ?? null,
        difficulty: q?.difficulty ?? 2,
        curriculumTopicId: q?.curriculumTopicId ?? null,
        type: q?.type ?? "",
        content: q?.content ?? null,
        hasImage: q?.hasImage ?? false,
        answer: q?.answer ?? "",
        topic,
        optionCount: q?.content?.options?.length ?? 0,
        // Sorunun kendisi yeni kağıtta kullanılabilir mi (kurma ekranı yalnızca onaylı ve arşivde olmayan soruları alır)
        blocked: !q ? ("missing" as const) : q.archived ? ("archived" as const) : q.pending ? ("pending" as const) : null,
        candidates,
      };
    })
    .sort((a, b) => b.wrong - a.wrong || a.section.localeCompare(b.section, "tr") || a.no - b.no);

  const groups = groupPracticeItems<PracticeCandidate, (typeof items)[number]>(items, CANDIDATE_LIMIT);
  return { ...base, items, groups };
}

export type PracticeSuggestions = NonNullable<Awaited<ReturnType<typeof practiceSuggestions>>>;
export type PracticeSuggestionItem = PracticeSuggestions["items"][number];
export type PracticeSuggestionGroup = PracticeSuggestions["groups"][number];
