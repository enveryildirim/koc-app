import type { Prisma } from "@prisma/client";
import type { CatalogRename } from "@/modules/catalog";
import { tidyBank } from "./maintenance";

/** Katalogda adı değişen ders ya da düzeyin adını sorulara yazar; arama anahtarı ve kazanım bağı tidyBank ile yenilenir. */
export async function syncQuestionNames(ownerId: string, r: CatalogRename, tx: Prisma.TransactionClient) {
  if (r.subject) await tx.questionItem.updateMany({ where: { ownerId, subjectId: r.subject.id, subject: { not: r.subject.name } }, data: { subject: r.subject.name } });
  if (r.level) await tx.questionItem.updateMany({ where: { ownerId, levelId: r.level.id, grade: { not: r.level.name } }, data: { grade: r.level.name } });
  await tidyBank(ownerId, tx);
}
