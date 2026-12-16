import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { matchOutcome, type OutcomeRow } from "@/modules/curriculum";
import { curriculumOutcomes } from "@/modules/curriculum/server";
import { isQuestionType, parseContent, searchKey, type BankScope, type QuestionType } from "../index";

/** Süzgeçteki zorluk (adres parametresi): geçersizse orta. */
function cleanDifficulty(v: unknown) {
  const d = Math.round(Number(v));
  return d >= 1 && d <= 3 ? d : 2;
}

export type ItemFilter = {
  subject?: string;
  grade?: string;
  topic?: string;
  difficulty?: string;
  sourceId?: string;
  /** MC | TF | OPEN | FILL */
  type?: string;
  /** "cevap" = cevabı girilmemiş, "konu" = konusu girilmemiş, "kazanim" = müfredata bağlı değil, "cozum" = çözümü yazılmamış */
  missing?: string;
  q?: string;
  /** Yalnızca bu sorular / bu sorular hariç (kullanım süzgeçleri; kullanım exams'ten hesaplanıp verilir) */
  only?: string[];
  except?: string[];
  /** Verilirse bu sıra önce gelir (ör. en çok kullanılan); kalanlar yeniden eskiye */
  rank?: string[];
  /** true: yalnızca arşivdekiler; aksi hâlde arşivdekiler listelenmez */
  archived?: boolean;
  /** true: yalnızca onay bekleyenler (yapay zekâ ile eklenen); aksi hâlde onay bekleyenler listelenmez */
  review?: boolean;
  /** Yapay zekâ bağlantısının ders / düzey kapsamı */
  scope?: BankScope;
};

/** Kapsam koşulu: yalnızca izin verilen derslerin ve düzeylerin soruları. */
export function scopeWhere(scope: BankScope | undefined): Prisma.QuestionItemWhereInput {
  const where: Prisma.QuestionItemWhereInput = {};
  if (scope?.subjectIds) where.subjectId = { in: scope.subjectIds };
  if (scope?.levelIds) where.levelId = { in: scope.levelIds };
  return where;
}

const PAGE_SIZE = 120;
/** Cevabı eksik sayılan sorular: açık uçluda örnek cevap isteğe bağlıdır. */
export const NO_ANSWER: Prisma.QuestionItemWhereInput = { answer: "", type: { not: "OPEN" } };

/** Süzgeçten veritabanı koşulu (liste ve onay kuyruğu ortak). */
export function whereOf(ownerId: string, f: ItemFilter) {
  const where: Prisma.QuestionItemWhereInput = { ownerId, archivedAt: f.archived ? { not: null } : null, needsReview: !!f.review && !f.archived, withdrawnByAuthorAt: null };
  if (f.archived) delete where.needsReview;
  if (f.subject) where.subject = f.subject;
  if (f.grade) where.grade = f.grade;
  if (f.topic) where.topic = f.topic;
  if (f.difficulty) where.difficulty = cleanDifficulty(f.difficulty);
  if (f.sourceId) where.sourceId = f.sourceId;
  if (f.type && isQuestionType(f.type)) where.type = f.type;
  if (f.missing === "cevap") Object.assign(where, NO_ANSWER, f.type && isQuestionType(f.type) && f.type !== "OPEN" ? { type: f.type } : {});
  if (f.missing === "konu") where.topic = "";
  if (f.missing === "kazanim") where.curriculumTopicId = null;
  if (f.missing === "cozum") where.explanation = "";
  // Türkçe harflerde büyük/küçük harf ayırmadan: saklanan anahtar ve aranan sözcük aynı işlemden geçer
  if (f.q && searchKey(f.q)) where.searchText = { contains: searchKey(f.q) };
  if (f.only || f.except) where.id = { ...(f.only ? { in: f.only } : {}), ...(f.except ? { notIn: f.except } : {}) };
  Object.assign(where, scopeWhere(f.scope));
  return where;
}

/** Havuz listesi (yeniden eskiye, sayfalı) ve filtreye uyan toplam soru sayısı. */
export async function listItems(ownerId: string, f: ItemFilter = {}, page = 1) {
  const where = whereOf(ownerId, f);
  const select = {
    id: true, subject: true, topic: true, grade: true, difficulty: true, level: true, answer: true, origin: true, page: true,
    type: true, content: true, imageKey: true, curriculumTopicId: true, archivedAt: true, explanation: true, sourceNote: true,
    needsReview: true, agentNote: true, aiBy: true, basis: true, answerBy: true, transcript: true, transcriptBy: true, source: { select: { name: true } },
    personalQuestionId: true, publication: { select: { questionId: true } },
  } satisfies Prisma.QuestionItemSelect;
  const orderBy: Prisma.QuestionItemOrderByWithRelationInput[] = [{ createdAt: "desc" }, { page: "asc" }];
  const skip = (Math.max(1, page) - 1) * PAGE_SIZE;
  let total: number;
  let rows: Prisma.QuestionItemGetPayload<{ select: typeof select }>[];
  const manyIds = (f.only?.length ?? 0) + (f.except?.length ?? 0) > 500;
  if (f.rank?.length || manyIds) {
    // Uzun kimlik listelerini SQLite'a göndermeden süz; sayfa için yalnızca gerekli kayıtları getir.
    if (manyIds) delete where.id;
    let ids = (await prisma.questionItem.findMany({ where, orderBy, select: { id: true } })).map((r) => r.id);
    if (manyIds) {
      const only = f.only && new Set(f.only);
      const except = f.except && new Set(f.except);
      ids = ids.filter((id) => (!only || only.has(id)) && !except?.has(id));
    }
    if (f.rank?.length) {
      const pos = new Map(f.rank.map((id, i) => [id, i]));
      ids.sort((a, b) => (pos.get(a) ?? Infinity) - (pos.get(b) ?? Infinity));
    }
    total = ids.length;
    const slice = ids.slice(skip, skip + PAGE_SIZE);
    const got = new Map((await prisma.questionItem.findMany({ where: { ownerId, id: { in: slice } }, select })).map((r) => [r.id, r]));
    rows = slice.flatMap((id) => {
      const r = got.get(id);
      return r ? [r] : [];
    });
  } else {
    [total, rows] = await Promise.all([prisma.questionItem.count({ where }), prisma.questionItem.findMany({ where, orderBy, skip, take: PAGE_SIZE, select })]);
  }
  const outcomes = rows.some((r) => r.curriculumTopicId) ? new Map((await curriculumOutcomes(ownerId)).map((o) => [o.id, o])) : new Map<string, OutcomeRow>();
  const items = rows.map(({ imageKey, content, curriculumTopicId, archivedAt, transcript, publication, personalQuestionId, ...r }) => {
    const o = curriculumTopicId ? outcomes.get(curriculumTopicId) : undefined;
    return {
      ...r,
      content: parseContent(content),
      transcript: parseContent(transcript),
      hasImage: !!imageKey,
      archived: !!archivedAt,
      generalPublished: !!publication,
      fromPersonal: !!personalQuestionId,
      outcome: o ? { code: o.code, text: o.outcome, unit: o.unit } : null,
    };
  });
  return { total, items, pageSize: PAGE_SIZE };
}

/**
 * Özet sayıları ve filtre seçenekleri (arşivdekiler ve onay bekleyenler hariç): dersler, ders → konular, türlere göre sayılar.
 * grades: havuzdaki bütün soruların (onay bekleyen ve arşivdekiler dahil) sınıf / seviyeleri; seçim listeleri bunu da içerir ki kayıtlı değer kaybolmasın.
 * used verilirse (kullanılmış soru kimlikleri, exams > bankUsage) hiç kullanılmamış soru sayısı da döner.
 */
export async function bankSummary(ownerId: string, used?: string[], filterScope?: { archived: boolean; review: boolean }) {
  const active = whereOf(ownerId, {});
  const [total, noAnswer, archived, pendingGroups, unused, groups, types, gradeRows, scopeGroups] = await Promise.all([
    prisma.questionItem.count({ where: active }),
    prisma.questionItem.count({ where: { ...active, ...NO_ANSWER } }),
    prisma.questionItem.count({ where: { ownerId, archivedAt: { not: null }, withdrawnByAuthorAt: null } }),
    prisma.questionItem.groupBy({ by: ["subject"], where: whereOf(ownerId, { review: true }), _count: { _all: true } }),
    used ? prisma.questionItem.count({ where: { ...active, id: { notIn: used } } }) : Promise.resolve(null),
    prisma.questionItem.groupBy({ by: ["subject", "topic"], where: active, _count: { _all: true } }),
    prisma.questionItem.groupBy({ by: ["type"], where: active, _count: { _all: true } }),
    prisma.questionItem.groupBy({ by: ["grade"], where: { ownerId } }),
    filterScope?.archived || filterScope?.review
      ? prisma.questionItem.groupBy({ by: ["subject", "topic"], where: whereOf(ownerId, filterScope) })
      : null,
  ]);
  function topicsOf(rows: { subject: string; topic: string }[]) {
    const topics: Record<string, string[]> = {};
    for (const { subject, topic } of rows) {
      const list = (topics[subject] ??= []);
      if (topic) list.push(topic);
    }
    for (const list of Object.values(topics)) list.sort((a, b) => a.localeCompare(b, "tr"));
    return topics;
  }
  const topics = topicsOf(groups);
  const filterTopics = scopeGroups ? topicsOf(scopeGroups) : topics;
  const subjects = Object.keys(topics).sort((a, b) => a.localeCompare(b, "tr"));
  const pending = pendingGroups.reduce((sum, g) => sum + g._count._all, 0);
  const pendingSubjects = pendingGroups.map((g) => g.subject).sort((a, b) => a.localeCompare(b, "tr"));
  const byType = Object.fromEntries(types.map((t) => [t.type, t._count._all])) as Partial<Record<QuestionType, number>>;
  const grades = gradeRows.map((g) => g.grade).filter(Boolean);
  return { total, noAnswer, archived, pending, pendingSubjects, unused, subjects, topics, byType, grades, filterTopics };
}

/**
 * Müfredattaki bir konuyla eşleşmeyen sorular (ders, düzey, konu → sayı); müfredat sayfasındaki uyarı için.
 * Kayıtlı bağa değil, müfredatın şimdiki hâline bakar (bağ, havuz açılınca tidyBank ile yenilenir). Konusu boş olanlar sayılmaz.
 * Arşivdekiler ve onay bekleyenler hariç.
 */
export async function unlinkedTopics(ownerId: string) {
  const [rows, groups] = await Promise.all([
    curriculumOutcomes(ownerId),
    prisma.questionItem.groupBy({ by: ["subject", "grade", "topic"], where: { ownerId, archivedAt: null, needsReview: false, topic: { not: "" } }, _count: { _all: true } }),
  ]);
  return groups
    .filter((g) => !matchOutcome(rows, { subject: g.subject, grade: g.grade, topic: g.topic }))
    .map((g) => ({ subject: g.subject, grade: g.grade, topic: g.topic, count: g._count._all }));
}
