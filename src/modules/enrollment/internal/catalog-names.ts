import { prisma } from "@/shared/db";
import type { CatalogRename } from "@/modules/catalog";

/** Katalogda adı değişen düzeyin adını sınıflara yazar. */
export async function syncClassroomLevels(ownerId: string, r: CatalogRename) {
  if (!r.level) return;
  await prisma.classroom.updateMany({ where: { ownerId, levelId: r.level.id, level: { not: r.level.name } }, data: { level: r.level.name } });
}
