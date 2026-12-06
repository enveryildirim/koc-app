import { prisma } from "@/shared/db";
import type { CatalogRename } from "@/modules/catalog";
import { pickKeptPlan, planMerge } from "../merge";

/**
 * Katalogda adı değişen dersin adını yıllık planlara yazar. Aynı sınıfta aynı yıl bu adla başka plan varsa (eski veride aynı derse
 * düşen iki plan) o plan eski adıyla kalır: (sınıf, ders adı, yıl) tekildir.
 */
export async function syncPlanNames(ownerId: string, r: CatalogRename) {
  if (!r.subject) return;
  const name = r.subject.name;
  const [stale, taken] = await Promise.all([
    prisma.lessonPlan.findMany({ where: { ownerId, subjectId: r.subject.id, subject: { not: name } }, select: { id: true, classroomId: true, year: true } }),
    prisma.lessonPlan.findMany({ where: { ownerId, subject: name }, select: { classroomId: true, year: true } }),
  ]);
  const busy = new Set(taken.map((p) => `${p.classroomId}|${p.year}`));
  const ids = stale.filter((p) => !busy.has(`${p.classroomId}|${p.year}`) && busy.add(`${p.classroomId}|${p.year}`)).map((p) => p.id);
  if (ids.length) await prisma.lessonPlan.updateMany({ where: { id: { in: ids } }, data: { subject: name } });
}

/**
 * Sınıfın dersi başka bir katalog dersine geçtiğinde sınıfın o dersteki yıllık planları da geçer. Aynı yıl için yeni derste zaten plan
 * varsa iki plan birleşir (planMerge): işlenmiş konusu çok olan kalır, ötekinin işlendi işaretleri eşleşen satıra geçer.
 * remap: silinen plan satırı → kalan satır (null = karşılığı yok); çağıran değerlendirme bağlarını buna göre günceller
 * (assessment > relinkPlanItems). Taşınan / birleşen plan sayısını ve remap'i döndürür.
 */
export async function moveClassPlans(ownerId: string, classroomId: string, from: { id: string | null; name: string }, to: { id: string; name: string }) {
  const select = {
    id: true,
    year: true,
    updatedAt: true,
    items: { select: { id: true, topic: true, unit: true, curriculumTopicId: true, doneDate: true, sessionId: true }, orderBy: { order: "asc" as const } },
  };
  const [plans, existing] = await Promise.all([
    prisma.lessonPlan.findMany({ where: { ownerId, classroomId, OR: [...(from.id ? [{ subjectId: from.id }] : []), { subject: from.name }] }, select }),
    prisma.lessonPlan.findMany({ where: { ownerId, classroomId, OR: [{ subjectId: to.id }, { subject: to.name }] }, select }),
  ]);
  const remap: Record<string, string | null> = {};
  let merged = 0;
  for (const p of plans) {
    const other = existing.find((e) => e.year === p.year && e.id !== p.id);
    let keptId = p.id;
    if (other) {
      const kept = pickKeptPlan([p, other]);
      const drop = kept.id === p.id ? other : p;
      const m = planMerge(kept, drop);
      Object.assign(remap, m.remap);
      await prisma.$transaction([
        ...m.done.map((d) => prisma.planItem.update({ where: { id: d.id }, data: { doneDate: d.doneDate, sessionId: d.sessionId } })),
        prisma.lessonPlan.delete({ where: { id: drop.id } }),
      ]);
      keptId = kept.id;
      merged++;
    }
    await prisma.lessonPlan.update({ where: { id: keptId }, data: { subject: to.name, subjectId: to.id } });
  }
  return { moved: plans.length - merged, merged, remap };
}
