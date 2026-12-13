import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { subjectKey } from "@/modules/catalog";
import { formulaSearch, parseContent, plainText, searchKey } from "../written";

const selectable = { archivedAt: null, needsReview: false, withdrawnByAuthorAt: null };
const searchableFields = { id: true, subject: true, topic: true, text: true, content: true, transcript: true } as const;
const formulaSearchKey = (s: string) => s.toLocaleLowerCase("tr").normalize("NFC").replace(/\s+/g, " ").trim();

/** Seçim ve öneri için gerekli alanlar. Soru içeriği yalnızca görüntülenecek kimlikler için ayrıca alınır. */
export async function bankPickerItems(ownerId: string, subjects?: string[], include: string[] = []) {
  const keys = subjects && new Set(subjects.map(subjectKey));
  const names = keys && (await prisma.questionItem.groupBy({
    by: ["subject"], where: { ownerId, ...selectable },
  })).map((row) => row.subject).filter((subject) => keys.has(subjectKey(subject)));
  const usable = { ...selectable, ...(names && { subject: { in: names } }) };
  const rows = await prisma.questionItem.findMany({
    where: { ownerId, ...(include.length ? { OR: [usable, { id: { in: include } }] } : usable) },
    orderBy: [{ createdAt: "desc" }, { page: "asc" }, { id: "asc" }],
    select: {
      id: true, subject: true, topic: true, curriculumTopicId: true, grade: true, difficulty: true, answer: true, type: true,
      content: true, imageKey: true, archivedAt: true, needsReview: true, withdrawnByAuthorAt: true,
    },
  });
  const namesInScope = names && new Set(names);
  return rows.map(({ imageKey, content, archivedAt, needsReview, withdrawnByAuthorAt, ...r }) => ({
    ...r,
    optionCount: parseContent(content)?.options?.length ?? null,
    hasImage: !!imageKey,
    selectionOnly: !!(archivedAt || needsReview || withdrawnByAuthorAt || (namesInScope && !namesInScope.has(r.subject))),
  }));
}

/** Öğretmenin onayladığı görsel metinler de havuzun saklanan arama anahtarındadır. */
export async function searchBankPickerItems(ownerId: string, query: string, subject: string, grade: string) {
  if (!query.trim()) return [];
  const term = searchKey(query);
  const where = { ownerId, ...selectable, ...(subject && { subject }), ...(grade && { grade }) };
  // Standart anahtar işlem işaretlerini siler. Formül aramasında "2 + 2", "2 - 2" ile eşleşmemeli.
  if (!term || formulaSearch(query)) {
    const rows = await prisma.questionItem.findMany({ where, select: searchableFields });
    const literal = formulaSearchKey(query);
    return rows.filter((row) => {
      const content = parseContent(row.content || row.transcript);
      return [row.topic, row.text, content && plainText(content)].some((text) => text && formulaSearchKey(text).includes(literal));
    }).map((row) => row.id);
  }
  const [matches, legacy] = await Promise.all([
    prisma.questionItem.findMany({ where: { ...where, searchText: { contains: term } }, select: { id: true } }),
    prisma.questionItem.findMany({
      where: { ...where, searchText: "" },
      select: searchableFields,
    }),
  ]);
  for (const row of legacy) {
    const content = parseContent(row.content || row.transcript);
    if (searchKey([row.subject, row.topic, row.text, content && plainText(content)].join(" ")).includes(term)) matches.push({ id: row.id });
  }
  return matches.map((row) => row.id);
}

/** Yalnız geçerli sayfa ve seçili soruların önizleme içeriği. */
export async function bankPickerContents(ownerId: string, ids: string[]) {
  const rows = await prisma.questionItem.findMany({ where: { ownerId, id: { in: ids } }, select: { id: true, content: true } });
  return rows.map(({ id, content }) => ({ id, content: parseContent(content) }));
}

/** Etiketli sorularla çalışma hazırlamak için yalnızca kullanılabilir havuz kayıtları. */
export async function bankPracticeCandidates(ownerId: string, topics: { outcomeId?: string; subject: string; grade: string; topic: string }[]) {
  const scopes = [...new Map(topics.map((topic) => [JSON.stringify(topic), topic])).values()];
  if (!scopes.length) return [];
  const outcomeIds = [...new Set(scopes.flatMap((row) => row.outcomeId ?? []))];
  return prisma.questionItem.findMany({
    where: { ownerId, ...selectable, OR: [
      ...(outcomeIds.length ? [{ curriculumTopicId: { in: outcomeIds } }] : []),
      ...scopes.filter((row) => !row.outcomeId && row.subject && row.grade && row.topic)
        .map(({ subject, grade, topic }) => ({ subject, grade, topic })),
    ] },
    orderBy: [{ difficulty: "asc" }, { createdAt: "desc" }, { id: "asc" }],
    select: { id: true, subject: true, grade: true, topic: true, curriculumTopicId: true },
  });
}

/**
 * Verilen kimliklerden kurumun olan sorular (tür, cevap, konu ve içerikle). Başka kurumun ya da silinmiş sorular dönmez.
 * Arşivdekiler döner (eski kitapçıklar basılabilsin); yeni sınavda kullanılıp kullanılamayacağına `archived` ile karar verilir.
 * Onay bekleyen soru (yapay zekâ ile eklenmiş, öğretmen onaylamamış) yeni sınavda kullanılamaz: `pending`.
 */
export async function bankItemsByIds(ownerId: string, ids: string[], db: Pick<Prisma.TransactionClient, "questionItem"> = prisma) {
  if (!ids.length) return [];
  const rows = await db.questionItem.findMany({
    where: { ownerId, id: { in: ids } },
    select: { id: true, subject: true, topic: true, curriculumTopicId: true, grade: true, level: true, answer: true, explanation: true, crop: true, type: true, content: true, imageKey: true, archivedAt: true, needsReview: true },
  });
  return rows.map(({ imageKey, content, archivedAt, needsReview, ...r }) => ({ ...r, content: parseContent(content), hasImage: !!imageKey, archived: !!archivedAt, pending: needsReview }));
}
