import type { Prisma } from "@prisma/client";
import type { CatalogRename } from "@/modules/catalog";

/** Katalogda adı değişen dersin adını ödevlere yazar. */
export async function syncHomeworkNames(ownerId: string, r: CatalogRename, tx: Prisma.TransactionClient) {
  if (!r.subject) return;
  await tx.homework.updateMany({ where: { ownerId, subjectId: r.subject.id, subject: { not: r.subject.name } }, data: { subject: r.subject.name } });
}

/**
 * Sınıfın dersi başka bir katalog dersine geçtiğinde (Dersler'de ders değiştirildi) sınıfın o dersteki ödevleri de yeni derse geçer.
 * from: eski katalog dersi (yoksa null) ve eski ad. Taşınan ödev sayısını döndürür.
 */
export async function moveClassHomework(ownerId: string, classroomId: string, from: { id: string | null; name: string }, to: { id: string; name: string }, tx: Prisma.TransactionClient) {
  const r = await tx.homework.updateMany({
    where: { ownerId, classroomId, OR: [...(from.id ? [{ subjectId: from.id }] : []), { subject: from.name }] },
    data: { subject: to.name, subjectId: to.id },
  });
  return r.count;
}
