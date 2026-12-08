import type { Prisma } from "@prisma/client";
import type { CatalogRename } from "@/modules/catalog";

/** Katalogda adı değişen dersin adını sınıf derslerine ve programdaki satırlara yazar (geçmiş yoklama oturumları olduğu gibi kalır). */
export async function syncCourseNames(ownerId: string, r: CatalogRename, tx: Prisma.TransactionClient) {
  if (!r.subject) return;
  const { id, name } = r.subject;
  await tx.course.updateMany({ where: { ownerId, subjectId: id, name: { not: name } }, data: { name } })
  await tx.scheduleSlot.updateMany({ where: { ownerId, course: { subjectId: id }, subject: { not: name } }, data: { subject: name } })
}
