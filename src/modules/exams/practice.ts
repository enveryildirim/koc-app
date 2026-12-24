import { levelKey } from "@/modules/catalog";
import { topicKey } from "@/modules/curriculum";
import { isOptical, opticalLetter, QUESTION_TYPES, type QuestionType } from "@/modules/question-bank";
import { choicesFor, EXAM_TYPES, LETTERS } from "./domain";

/** Yanlış yapılan soruya öneri eşleşme katmanı (öncelik sırası: sibling → same → outcome → topic). */
export type PracticeMatchKind = "sibling" | "same" | "outcome" | "topic";

export const PRACTICE_MATCH_KINDS: Record<PracticeMatchKind, { label: string; hint: string }> = {
  sibling: { label: "Benzer soru", hint: "Aynı kalıp, başka sayılar ya da farklı cevap" },
  same: { label: "Aynı soru", hint: "Havuzda neredeyse aynı soru" },
  outcome: { label: "Aynı kazanım", hint: "Aynı müfredat kazanımından havuzdaki başka bir soru" },
  topic: { label: "Aynı konu", hint: "Aynı ders ve konudan havuzdaki başka bir soru" },
};

const MATCH_RANK: Record<PracticeMatchKind, number> = {
  sibling: 0,
  same: 1,
  outcome: 2,
  topic: 3,
};

const sameLevel = (
  a: { levelId?: string | null; grade?: string },
  b: { levelId?: string | null; grade?: string },
) => {
  if (a.levelId && b.levelId) return a.levelId === b.levelId;
  return !!a.grade && !!b.grade && levelKey(a.grade) === levelKey(b.grade);
};

export type RankableCandidate = {
  id: string;
  match: PracticeMatchKind;
  seen: boolean;
  uses: number;
  grade: string;
  levelId?: string | null;
  difficulty: number;
};

/**
 * Adayları tekilleştirir (en güçlü katmanı korur) ve öncelik sırasına göre dizer:
 * eşleşme katmanı → sınıfın görmediği → aynı düzey → en az kullanılan → yakın zorluk → kimlik.
 */
export function rankPracticeCandidates<T extends RankableCandidate>(
  candidates: T[],
  target: { levelId?: string | null; grade?: string; difficulty?: number },
  limit = 30,
): T[] {
  const best = new Map<string, T>();
  for (const c of candidates) {
    const prev = best.get(c.id);
    if (!prev || MATCH_RANK[c.match] < MATCH_RANK[prev.match]) best.set(c.id, c);
  }
  const targetDiff = target.difficulty ?? 2;
  return [...best.values()]
    .sort((a, b) => {
      const rank = MATCH_RANK[a.match] - MATCH_RANK[b.match];
      if (rank) return rank;
      if (a.seen !== b.seen) return a.seen ? 1 : -1;
      const aLvl = sameLevel(a, target);
      const bLvl = sameLevel(b, target);
      if (aLvl !== bLvl) return aLvl ? -1 : 1;
      if (a.uses !== b.uses) return a.uses - b.uses;
      const diffGap = Math.abs(a.difficulty - targetDiff) - Math.abs(b.difficulty - targetDiff);
      if (diffGap) return diffGap;
      return a.id.localeCompare(b.id);
    })
    .slice(0, Math.max(0, limit));
}

export type GroupablePracticeItem<C extends RankableCandidate = RankableCandidate> = {
  id: string;
  section: string;
  no: number;
  wrong: number;
  topic: string;
  curriculumTopicId: string | null;
  grade: string;
  levelId: string | null;
  difficulty: number;
  candidates: C[];
};

export type PracticeGroup<W extends GroupablePracticeItem<C>, C extends RankableCandidate> = {
  key: string;
  section: string;
  topic: string;
  curriculumTopicId: string | null;
  grade: string;
  levelId: string | null;
  maxWrong: number;
  totalWrong: number;
  wrongs: W[];
  candidates: C[];
};

/**
 * Yanlış soruları bölüm + kazanım/konu anahtarına göre tek kartta toplar.
 * Konusu ve kazanımı olmayan sorular tek başına ayrı kartta kalır.
 */
export function groupPracticeItems<C extends RankableCandidate, W extends GroupablePracticeItem<C>>(
  items: W[],
  limitPerGroup = 30,
): PracticeGroup<W, C>[] {
  const buckets = new Map<string, { key: string; section: string; topic: string; curriculumTopicId: string | null; wrongs: W[] }>();
  for (const item of items) {
    const key = item.curriculumTopicId
      ? `${item.section}|outcome:${item.curriculumTopicId}`
      : item.topic.trim()
        ? `${item.section}|topic:${topicKey(item.topic)}`
        : `item:${item.id}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.wrongs.push(item);
      if (!existing.topic && item.topic) existing.topic = item.topic;
    } else {
      buckets.set(key, {
        key,
        section: item.section,
        topic: item.topic,
        curriculumTopicId: item.curriculumTopicId,
        wrongs: [item],
      });
    }
  }

  return [...buckets.values()]
    .map((b) => {
      const wrongs = [...b.wrongs].sort((a, z) => z.wrong - a.wrong || a.no - z.no);
      const first = wrongs[0];
      const avgDifficulty = wrongs.reduce((sum, w) => sum + (w.difficulty || 2), 0) / wrongs.length;
      const merged = rankPracticeCandidates(
        wrongs.flatMap((w) => w.candidates),
        { levelId: first.levelId, grade: first.grade, difficulty: avgDifficulty },
        limitPerGroup,
      );
      return {
        key: b.key,
        section: b.section,
        topic: b.topic,
        curriculumTopicId: b.curriculumTopicId,
        grade: first.grade,
        levelId: first.levelId,
        maxWrong: Math.max(...wrongs.map((w) => w.wrong)),
        totalWrong: wrongs.reduce((sum, w) => sum + w.wrong, 0),
        wrongs,
        candidates: merged,
      };
    })
    .sort((a, b) =>
      b.maxWrong - a.maxWrong ||
      b.totalWrong - a.totalWrong ||
      a.section.localeCompare(b.section, "tr") ||
      a.wrongs[0].no - b.wrongs[0].no,
    );
}

/**
 * Seçili soru kimliklerini tekilleştirip ders adına göre (ilk görülme sırasıyla) bölümlere ayırır.
 */
export function buildSubjectSections(ids: string[], subjectOf: (id: string) => string): { name: string; items: string[] }[] {
  const seen = new Set<string>();
  const map = new Map<string, string[]>();
  for (const id of ids) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const name = (subjectOf(id) || "").trim().slice(0, 60) || "Genel";
    const list = map.get(name);
    if (list) list.push(id);
    else map.set(name, [id]);
  }
  return [...map.entries()].map(([name, items]) => ({ name, items }));
}

export type ExamEligibilityInfo = {
  label: string;
  type: string;
  answer: string;
  optionCount: number;
};

export type ExamEligibilityIssue = {
  id: string;
  label: string;
  reason: string;
};

/**
 * Seçili soruların optik puanlanan bir denemeye uygunluğunu kontrol eder.
 */
export function examEligibilityIssues(
  ids: string[],
  infoOf: (id: string) => ExamEligibilityInfo | undefined,
  examType = "SERBEST",
): ExamEligibilityIssue[] {
  const allowed = LETTERS.slice(0, choicesFor(examType));
  const examLabel = EXAM_TYPES[examType]?.label ?? examType;
  const seen = new Set<string>();
  const issues: ExamEligibilityIssue[] = [];
  for (const id of ids) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const info = infoOf(id);
    if (!info) continue;
    if (!isOptical(info.type)) {
      const typeLabel = QUESTION_TYPES[info.type as QuestionType]?.label.toLocaleLowerCase("tr") ?? info.type;
      issues.push({ id, label: info.label, reason: `${typeLabel} optikle okunamaz` });
      continue;
    }
    if (info.optionCount > allowed.length) {
      issues.push({ id, label: info.label, reason: `${info.optionCount} şık var, bu türde en fazla ${allowed.length}` });
      continue;
    }
    const letter = opticalLetter(info.type, info.answer);
    if (!letter) {
      issues.push({ id, label: info.label, reason: "doğru cevap girilmemiş" });
      continue;
    }
    if (!allowed.includes(letter)) {
      issues.push({ id, label: info.label, reason: `${letter} şıkkı ${examLabel} türünde yok` });
    }
  }
  return issues;
}
