import { prisma } from "@/shared/db";
import type { CatalogRename } from "@/modules/catalog";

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
 * varsa o yılın eski planı olduğu gibi kalır. Taşınan ve kalan plan sayısını döndürür.
 */
export async function moveClassPlans(ownerId: string, classroomId: string, from: { id: string | null; name: string }, to: { id: string; name: string }) {
  const [plans, existing] = await Promise.all([
    prisma.lessonPlan.findMany({ where: { ownerId, classroomId, OR: [...(from.id ? [{ subjectId: from.id }] : []), { subject: from.name }] }, select: { id: true, year: true } }),
    prisma.lessonPlan.findMany({ where: { ownerId, classroomId, OR: [{ subjectId: to.id }, { subject: to.name }] }, select: { year: true } }),
  ]);
  const busy = new Set(existing.map((p) => p.year));
  const move = plans.filter((p) => !busy.has(p.year));
  if (move.length) await prisma.lessonPlan.updateMany({ where: { id: { in: move.map((p) => p.id) } }, data: { subject: to.name, subjectId: to.id } });
  return { moved: move.length, kept: plans.length - move.length };
}
