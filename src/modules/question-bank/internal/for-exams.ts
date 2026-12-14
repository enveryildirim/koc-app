import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { getFile } from "@/shared/storage";
import { parseContent } from "../written";

/** Deneme kurma ekranı için havuzdaki sorular (arşivdekiler ve onay bekleyenler hariç; etiketleri ve yazılanların içeriğiyle, yeniden eskiye). */
export async function bankPickerItems(ownerId: string, limit = 5000, include: string[] = [], filter?: { subjectIds: string[]; outcomeId?: string; skip?: number }) {
  const usable = { archivedAt: null, needsReview: false };
  const select = { id: true, subjectId: true, subject: true, topic: true, curriculumTopicId: true, grade: true, difficulty: true, answer: true, type: true, content: true, imageKey: true } as const;
  const [candidates, selected] = await Promise.all([
    prisma.questionItem.findMany({
      where: {
        ownerId, ...usable,
        ...(filter ? { subjectId: { in: filter.subjectIds }, ...(filter.outcomeId ? { curriculumTopicId: filter.outcomeId } : {}) } : {}),
        ...(include.length ? { id: { notIn: include } } : {}),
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
 * Onay bekleyen soru (yapay zekâ ile eklenmiş, öğretmen onaylamamış) yeni sınavda kullanılamaz: `pending`.
 */
export async function bankItemsByIds(ownerId: string, ids: string[], db: Pick<Prisma.TransactionClient, "questionItem"> = prisma) {
  if (!ids.length) return [];
  const rows = await db.questionItem.findMany({
    where: { ownerId, id: { in: ids } },
    select: { id: true, subjectId: true, subject: true, topic: true, curriculumTopicId: true, level: true, answer: true, explanation: true, crop: true, type: true, content: true, imageKey: true, archivedAt: true, needsReview: true },
  });
  return rows.map(({ content, archivedAt, needsReview, ...r }) => ({ ...r, content: parseContent(content), hasImage: !!r.imageKey, archived: !!archivedAt, pending: needsReview }));
}

/** Görseli, soru okunurken alınan depo sürümünden getirir. */
export function bankImageVersion(ownerId: string, imageKey: string) {
  return getFile(ownerId, imageKey);
}
