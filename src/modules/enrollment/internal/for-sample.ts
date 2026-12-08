import { prisma } from "@/shared/db";

/**
 * Örnek kurum (sample modülü) için: öğrenciler bugün eklenir ama örnek veride yıl başından beri sınıftadırlar.
 * Yılın sınıflarındaki, öncesi olmayan yerleşimleri eğitim yılının başlangıcına çeker; böylece geçmiş günlerin yoklaması,
 * denemesi ve raporu öğrenciyi o günkü sınıfında bulur. Gerçek kurum verisinde kullanılmaz.
 */
export async function startPlacementsAtYearStart(ownerId: string, academicYearId: string) {
  const year = await prisma.academicYear.findFirst({ where: { id: academicYearId, ownerId }, select: { startsOn: true } });
  if (!year) return 0;
  const placements = await prisma.studentPlacement.findMany({
    where: { classroom: { ownerId, academicYearId }, startsOn: { gt: year.startsOn } },
    select: { id: true, studentId: true, kind: true },
  });
  const counts = new Map<string, number>();
  for (const p of placements) counts.set(`${p.studentId}|${p.kind}`, (counts.get(`${p.studentId}|${p.kind}`) ?? 0) + 1);
  const ids = placements.filter((p) => counts.get(`${p.studentId}|${p.kind}`) === 1).map((p) => p.id);
  const r = await prisma.studentPlacement.updateMany({ where: { id: { in: ids } }, data: { startsOn: year.startsOn } });
  return r.count;
}
