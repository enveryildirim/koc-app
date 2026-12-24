import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { getFile } from "@/shared/storage";
import { subjectKey, topicKey } from "@/modules/curriculum";
import { curriculumOutcomes } from "@/modules/curriculum/server";
import { parseContent, searchKey } from "../written";

/**
 * Deneme kurma ekranı için havuzdaki sorular (etiketleri ve yazılanların içeriğiyle, yeniden eskiye).
 * Sınav kurarken seçilebilecek sorular (arşivde ve onay bekleyen olmayan) ve `include` ile istenen, süzgeçten bağımsız sorular.
 * `search`: soru kimliği ya da arama anahtarı (ders, konu, metin, kaynak notu). `only` / `except`: kimlik süzgeci (kullanım süzgeci için).
 */
export async function bankPickerItems(ownerId: string, limit = 5000, include: string[] = [], filter?: {
  subjectIds: string[]; outcomeId?: string; skip?: number; search?: string; only?: string[]; except?: string[];
}) {
  const usable = { archivedAt: null, needsReview: false };
  const select = { id: true, subjectId: true, subject: true, topic: true, curriculumTopicId: true, grade: true, difficulty: true, answer: true, type: true, content: true, imageKey: true, sourceNote: true } as const;
  const search = filter?.search?.trim() ?? "";
  const key = search ? searchKey(search) : "";
  const except = [...include, ...(filter?.except ?? [])];
  const [candidates, selected] = await Promise.all([
    prisma.questionItem.findMany({
      where: {
        ownerId, ...usable,
        ...(filter ? { subjectId: { in: filter.subjectIds }, ...(filter.outcomeId ? { curriculumTopicId: filter.outcomeId } : {}) } : {}),
        ...(search ? { OR: [{ id: search }, ...(key ? [{ searchText: { contains: key } }] : [])] } : {}),
        AND: [
          ...(except.length ? [{ id: { notIn: except } }] : []),
          ...(filter?.only ? [{ id: { in: filter.only } }] : []),
        ],
      },
      orderBy: [{ createdAt: "desc" }, { page: "asc" }, { id: "asc" }],
      skip: filter?.skip,
      take: limit,
      select,
    }),
    include.length ? prisma.questionItem.findMany({ where: { ownerId, id: { in: include } }, select }) : [],
  ]);
  const rows = [...candidates, ...selected];
  return rows.map(({ imageKey, content, ...r }) => ({ ...r, content: parseContent(content), hasImage: !!imageKey }));
}

/**
 * Verilen kimliklerden kurumun olan sorular (tür, cevap, konu ve içerikle). Başka kurumun ya da silinmiş sorular dönmez.
 * Arşivdekiler döner (eski kitapçıklar basılabilsin); yeni sınavda kullanılıp kullanılamayacağına `archived` ile karar verilir.
 * `unreviewed`: yapay zekânın doldurduğu, öğretmenin onaylamadığı alanlar ("answer", "explanation"); öğrenciye gösterilmez.
 * Onay bekleyen soru (yapay zekâ ile eklenmiş, öğretmen onaylamamış) yeni sınavda kullanılamaz: `pending`.
 */
export async function bankItemsByIds(ownerId: string, ids: string[], db: Pick<Prisma.TransactionClient, "questionItem"> = prisma) {
  if (!ids.length) return [];
  const rows = await db.questionItem.findMany({
    where: { ownerId, id: { in: ids } },
    select: { id: true, subjectId: true, subject: true, topic: true, curriculumTopicId: true, grade: true, levelId: true, difficulty: true, level: true, answer: true, explanation: true, crop: true, type: true, content: true, imageKey: true, archivedAt: true, needsReview: true, agentFilled: true },
  });
  return rows.map(({ content, archivedAt, needsReview, agentFilled, ...r }) => ({ ...r, unreviewed: agentFilled.split(" ").filter(Boolean), content: parseContent(content), hasImage: !!r.imageKey, archived: !!archivedAt, pending: needsReview }));
}

export type TopicCandidateSeed = {
  id: string;
  subjectId: string | null;
  subject: string;
  curriculumTopicId: string | null;
  topic: string;
};

export type TopicCandidate = {
  id: string;
  match: "outcome" | "topic";
  stem: string;
  options?: string[];
  answer: string;
  type: string;
  subject: string;
  subjectId: string | null;
  topic: string;
  curriculumTopicId: string | null;
  grade: string;
  levelId: string | null;
  difficulty: number;
  hasImage: boolean;
  cut: boolean;
};

/**
 * Yanlış yapılan sorular için havuzdaki aynı kazanım (`curriculumTopicId`) ve aynı ders+konu adayları.
 * Metni olmayan (kesilmiş / görsel) sorular da dahil edilir. Onay bekleyen, arşivdeki ve geri çekilen sorular hariç tutulur.
 * `excludeIds` SQLite IN/notIn sınırına takılmamak için bellekte süzülür.
 */
export async function topicCandidatesForItems(
  ownerId: string,
  seeds: TopicCandidateSeed[],
  excludeIds: string[] = [],
): Promise<Map<string, TopicCandidate[]>> {
  const out = new Map<string, TopicCandidate[]>();
  if (!seeds.length) return out;

  const outcomeIds = [...new Set(seeds.map((s) => s.curriculumTopicId).filter((x): x is string => !!x))];
  const outcomes = outcomeIds.length ? await curriculumOutcomes(ownerId) : [];
  const outcomeById = new Map(outcomes.map((o) => [o.id, o]));

  const seedMeta = seeds.map((s) => {
    const resolvedTopic = (s.curriculumTopicId ? outcomeById.get(s.curriculumTopicId)?.topic : "") || s.topic || "";
    const tKey = resolvedTopic.trim() ? topicKey(resolvedTopic) : "";
    return { ...s, sKey: subjectKey(s.subject), tKey };
  });

  const topicSeeds = seedMeta.filter((s) => !!s.tKey);
  if (!outcomeIds.length && !topicSeeds.length) return out;

  const subjectIds = [...new Set(topicSeeds.map((s) => s.subjectId).filter((x): x is string => !!x))];
  const unlinkedSubjectKeys = new Set(topicSeeds.filter((s) => !s.subjectId).map((s) => s.sKey).filter(Boolean));
  const fallbackNames = unlinkedSubjectKeys.size
    ? (await prisma.questionItem.groupBy({ by: ["subject"], where: { ownerId } }))
        .map((g) => g.subject)
        .filter((s) => unlinkedSubjectKeys.has(subjectKey(s)))
    : [];

  const or: Prisma.QuestionItemWhereInput[] = [];
  if (outcomeIds.length) or.push({ curriculumTopicId: { in: outcomeIds } });
  if (subjectIds.length) or.push({ subjectId: { in: subjectIds } });
  if (fallbackNames.length) or.push({ subject: { in: fallbackNames } });
  if (!or.length) return out;

  const excluded = new Set(excludeIds);
  const rows = await prisma.questionItem.findMany({
    where: { ownerId, archivedAt: null, needsReview: false, withdrawnByAuthorAt: null, OR: or },
    select: {
      id: true, subject: true, subjectId: true, topic: true, curriculumTopicId: true,
      grade: true, levelId: true, difficulty: true, type: true, answer: true,
      content: true, transcript: true, imageKey: true,
    },
  });

  const extraOutcomeIds = new Set(rows.map((r) => r.curriculumTopicId).filter((x): x is string => !!x && !outcomeById.has(x)));
  if (extraOutcomeIds.size && !outcomes.length) {
    for (const o of await curriculumOutcomes(ownerId)) outcomeById.set(o.id, o);
  }

  const parsedRows = rows
    .filter((r) => !excluded.has(r.id))
    .map((r) => {
      const c = parseContent(r.content) ?? parseContent(r.transcript);
      const outcomeTopic = r.curriculumTopicId ? outcomeById.get(r.curriculumTopicId)?.topic : undefined;
      const effectiveTopic = outcomeTopic || r.topic || "";
      return {
        row: r,
        sKey: subjectKey(r.subject),
        tKey: effectiveTopic.trim() ? topicKey(effectiveTopic) : "",
        topicLabel: effectiveTopic,
        cut: !r.content,
        stem: c?.stem ?? "",
        options: c?.options,
      };
    });

  for (const s of seedMeta) {
    if (!s.curriculumTopicId && !s.tKey) continue;
    const hits: TopicCandidate[] = [];
    for (const p of parsedRows) {
      const r = p.row;
      if (r.id === s.id) continue;
      let match: "outcome" | "topic" | null = null;
      if (s.curriculumTopicId && r.curriculumTopicId === s.curriculumTopicId) {
        match = "outcome";
      } else if (s.tKey && p.tKey === s.tKey) {
        const sameSub = s.subjectId && r.subjectId ? s.subjectId === r.subjectId : !!s.sKey && p.sKey === s.sKey;
        if (sameSub) match = "topic";
      }
      if (!match) continue;
      hits.push({
        id: r.id,
        match,
        stem: p.stem,
        options: p.options,
        answer: r.answer,
        type: r.type,
        subject: r.subject,
        subjectId: r.subjectId,
        topic: p.topicLabel,
        curriculumTopicId: r.curriculumTopicId,
        grade: r.grade,
        levelId: r.levelId,
        difficulty: r.difficulty,
        hasImage: !!r.imageKey,
        cut: p.cut,
      });
    }
    if (hits.length) out.set(s.id, hits);
  }
  return out;
}

/** Görseli, soru okunurken alınan depo sürümünden getirir. */
export function bankImageVersion(ownerId: string, imageKey: string) {
  return getFile(ownerId, imageKey);
}
