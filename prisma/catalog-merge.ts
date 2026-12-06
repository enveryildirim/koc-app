/**
 * Katalog birleşirken aynı sınıfta aynı derse düşen sınıf dersi ve yıllık planları tek kayıtta birleştirir (catalog-backfill.ts kullanır;
 * modül sınırı dışında, birden çok modülün tablosuna yazar). Kural: planning > planMerge / pickKeptPlan.
 */
import type { PrismaClient } from "@prisma/client";
import { pickKeptPlan, planMerge } from "../src/modules/planning/merge";

/**
 * drop sınıf dersini keep'e katar: program satırları, sözlü / yazılı değerlendirmeler ve dersin sınavları keep'e geçer; keep'in sorumlusu
 * yoksa drop'unki alınır; drop silinir. Geçmiş ders oturumları (yoklama) olduğu gibi kalır. Adları sonra alignNames eşitler.
 */
export async function mergeCourseInto(prisma: PrismaClient, keepId: string, dropId: string) {
  const [keep, drop] = await Promise.all([
    prisma.course.findUniqueOrThrow({ where: { id: keepId }, select: { teacherId: true } }),
    prisma.course.findUniqueOrThrow({ where: { id: dropId }, select: { teacherId: true } }),
  ]);
  const move = { where: { courseId: dropId }, data: { courseId: keepId } };
  await prisma.$transaction([
    prisma.scheduleSlot.updateMany(move),
    prisma.assessment.updateMany(move),
    prisma.exam.updateMany(move),
    ...(!keep.teacherId && drop.teacherId ? [prisma.course.update({ where: { id: keepId }, data: { teacherId: drop.teacherId } })] : []),
    prisma.course.delete({ where: { id: dropId } }),
  ]);
}

/**
 * Aynı sınıfın aynı yılına ait planları tek plana indirir: kalan plan pickKeptPlan ile seçilir; ötekilerin işlendi işaretleri ve
 * değerlendirme bağları eşleşen satıra geçer, sonra silinirler. Kalan planın kimliğini ve karşılığı bulunmayan satır sayısını döndürür.
 */
export async function mergePlanGroup(prisma: PrismaClient, planIds: string[]) {
  const plans = await prisma.lessonPlan.findMany({
    where: { id: { in: planIds } },
    select: { id: true, updatedAt: true, items: { select: { id: true, topic: true, unit: true, curriculumTopicId: true, doneDate: true, sessionId: true }, orderBy: { order: "asc" } } },
  });
  const kept = pickKeptPlan(plans);
  let unmatched = 0;
  for (const drop of plans.filter((p) => p.id !== kept.id)) {
    const m = planMerge(kept, drop);
    unmatched += m.unmatched;
    await prisma.$transaction([
      ...m.done.map((d) => prisma.planItem.update({ where: { id: d.id }, data: { doneDate: d.doneDate, sessionId: d.sessionId } })),
      ...Object.entries(m.remap).map(([from, to]) => prisma.assessment.updateMany({ where: { planItemId: from }, data: { planItemId: to } })),
      prisma.lessonPlan.delete({ where: { id: drop.id } }),
    ]);
    for (const d of m.done) kept.items.find((i) => i.id === d.id)!.doneDate = d.doneDate;
  }
  return { keptId: kept.id, unmatched };
}
