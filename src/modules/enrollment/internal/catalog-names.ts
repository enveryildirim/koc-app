import type { Prisma } from "@prisma/client";
import type { CatalogRename } from "@/modules/catalog";

/** Katalogda adı değişen düzeyin adını sınıflara yazar. */
export async function syncClassroomLevels(ownerId: string, r: CatalogRename, tx: Prisma.TransactionClient) {
  if (!r.level) return;
  await tx.classroom.updateMany({ where: { ownerId, levelId: r.level.id, level: { not: r.level.name } }, data: { level: r.level.name } });
}
