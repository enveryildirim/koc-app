import type { Prisma } from "@prisma/client";
import type { CatalogRename } from "@/modules/catalog";

/** Katalogda adı değişen ders ya da düzeyin adını müfredat satırlarına yazar. */
export async function syncCurriculumNames(ownerId: string, r: CatalogRename, tx: Prisma.TransactionClient) {
  if (r.subject) await tx.curriculumTopic.updateMany({ where: { ownerId, subjectId: r.subject.id, subject: { not: r.subject.name } }, data: { subject: r.subject.name } });
  if (r.level) await tx.curriculumTopic.updateMany({ where: { ownerId, levelId: r.level.id, grade: { not: r.level.name } }, data: { grade: r.level.name } });
}
