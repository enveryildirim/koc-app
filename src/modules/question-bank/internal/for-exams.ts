import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { getFile } from "@/shared/storage";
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
    select: { id: true, subjectId: true, subject: true, topic: true, curriculumTopicId: true, level: true, answer: true, explanation: true, crop: true, type: true, content: true, imageKey: true, archivedAt: true, needsReview: true, agentFilled: true },
  });
  return rows.map(({ content, archivedAt, needsReview, agentFilled, ...r }) => ({ ...r, unreviewed: agentFilled.split(" ").filter(Boolean), content: parseContent(content), hasImage: !!r.imageKey, archived: !!archivedAt, pending: needsReview }));
}

/** Görseli, soru okunurken alınan depo sürümünden getirir. */
export function bankImageVersion(ownerId: string, imageKey: string) {
  return getFile(ownerId, imageKey);
}
