import { DIFFICULTY, type QuestionContent, type SimilarKind } from "@/modules/question-bank";
import { EXAM_TYPES } from "../domain";

export type Item = {
  id: string;
  subject: string;
  topic: string;
  curriculumTopicId?: string | null;
  curriculumTopicName?: string;
  grade: string;
  difficulty: number;
  answer: string;
  type: string;
  content: QuestionContent | null;
  hasImage: boolean;
  /** Kaç sınav / çalışma kağıdında kullanıldı ve hangi sınıflar gördü (denemelerden hesaplanır) */
  uses: number;
  classIds: string[];
};
export type Sec = { name: string; target: number; items: string[] };
/** Soru → havuzdaki aynı / benzer sorular (iki yönlü; question-bank > similarPairs) */
export type SimilarMap = Record<string, { id: string; kind: SimilarKind }[]>;

export const IMG = (id: string) => `/api/org/question-bank/questions/${id}/image`;
export const PAGE = 40;

export const templateOf = (type: string): Sec[] => EXAM_TYPES[type].sections.map((s) => ({ name: s.name, target: type === "SERBEST" ? 0 : s.count, items: [] }));

export function shuffle<T>(a: T[]) {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

export type CourseOpt = { id: string; label: string; classroomId: string; classroomName: string; subject: string; level: string };

export const gradeName = (g: string) => (/^\d+$/.test(g) ? `${g}. sınıf` : g);
/** Arama anahtarı: büyük/küçük harf ve şapka önemsiz ("iman" → "îmân" bulunur). */
export const fold = (t: string) => t.toLocaleLowerCase("tr").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export const haystack = (q: Item) => fold([q.content?.stem ?? "", ...(q.content?.options ?? []), q.topic, q.curriculumTopicName].join(" "));
export const bankTopicName = (q: Item) => q.curriculumTopicName || q.topic;
export const bankTopicKey = (q: Pick<Item, "curriculumTopicId" | "topic" | "subject">) =>
  q.curriculumTopicId ? `outcome:${q.curriculumTopicId}` : q.topic ? JSON.stringify([q.subject, q.topic]) : "";
export type Filter = { subject: string; grade: string; topic: string; difficulty: string; q: string; unused: boolean; unseen: boolean; hideAdded: boolean };

/** Zorluk dağılımıyla rastgele seçim; önce hiç kullanılmamış sorular. */
export function pickByDifficulty(avail: Item[], mix: Record<number, number>, similar: SimilarMap, chosen: Set<string>) {
  const picked: string[] = [];
  const short: string[] = [];
  for (const d of [1, 2, 3]) {
    const want = mix[d] || 0;
    if (!want) continue;
    // Seçilmiş sorulara ve bu seferde seçilenlere aynı / benzer olan sorular alınmaz
    const cand = shuffle(avail.filter((q) => q.difficulty === d)).sort((a, b) => a.uses - b.uses);
    let got = 0;
    for (const q of cand) {
      if (got === want) break;
      if ((similar[q.id] ?? []).some((h) => chosen.has(h.id) || picked.includes(h.id))) continue;
      picked.push(q.id);
      got++;
    }
    if (got < want) short.push(`${DIFFICULTY[d].toLocaleLowerCase("tr")} ${want - got}`);
  }
  return { picked, short };
}

/**
 * Konulara göre seçim: her konudan istenen sayı, müfredat sırasıyla eklenir. Konu içinde zorluklar sırayla dağıtılır
 * (kolay, orta, zor, kolay…); her zorlukta önce hiç kullanılmamış sorular. Seçilenlere aynı / benzer sorular atlanır.
 */
export function pickByTopic(
  topicRows: { key: string; topic: string }[],
  perTopic: Record<string, number>,
  availTopic: Item[],
  similar: SimilarMap,
  chosen: Set<string>,
  keyOf: (question: Item) => string = bankTopicKey,
) {
  const picked: string[] = [];
  const short: string[] = [];
  for (const r of topicRows) {
    const want = perTopic[r.key] || 0;
    if (!want) continue;
    const groups = [1, 2, 3].map((d) => shuffle(availTopic.filter((q) => keyOf(q) === r.key && q.difficulty === d)).sort((a, b) => a.uses - b.uses));
    let got = 0;
    for (let round = 0; got < want && groups.some((g) => g.length); round++) {
      const g = groups[round % 3];
      const q = g.shift();
      if (!q) continue;
      if ((similar[q.id] ?? []).some((h) => chosen.has(h.id) || picked.includes(h.id))) continue;
      picked.push(q.id);
      got++;
    }
    if (got < want) short.push(`${r.topic} için ${want} istendi, ${got} uygun soru bulundu`);
  }
  return { picked, short };
}
