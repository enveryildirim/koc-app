import { prisma } from "@/shared/db";
import type { CatalogRename } from "@/modules/catalog";
import { tidyBank } from "./items";

/** Katalogda adı değişen ders ya da düzeyin adını sorulara yazar; arama anahtarı ve kazanım bağı tidyBank ile yenilenir. */
export async function syncQuestionNames(ownerId: string, r: CatalogRename) {
  await prisma.$transaction([
    ...(r.subject ? [prisma.questionItem.updateMany({ where: { ownerId, subjectId: r.subject.id, subject: { not: r.subject.name } }, data: { subject: r.subject.name } })] : []),
    ...(r.level ? [prisma.questionItem.updateMany({ where: { ownerId, levelId: r.level.id, grade: { not: r.level.name } }, data: { grade: r.level.name } })] : []),
  ]);
  await tidyBank(ownerId);
}
