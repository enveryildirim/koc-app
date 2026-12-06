import { prisma } from "@/shared/db";
import type { CatalogRename } from "@/modules/catalog";

/** Katalogda adı değişen dersin adını sınıf derslerine ve programdaki satırlara yazar (geçmiş yoklama oturumları olduğu gibi kalır). */
export async function syncCourseNames(ownerId: string, r: CatalogRename) {
  if (!r.subject) return;
  const { id, name } = r.subject;
  await prisma.$transaction([
    prisma.course.updateMany({ where: { ownerId, subjectId: id, name: { not: name } }, data: { name } }),
    prisma.scheduleSlot.updateMany({ where: { ownerId, course: { subjectId: id }, subject: { not: name } }, data: { subject: name } }),
  ]);
}
