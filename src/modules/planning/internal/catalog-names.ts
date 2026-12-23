import type { Prisma } from "@prisma/client";
import { conflict } from "@/shared/errors";
import type { CatalogRename } from "@/modules/catalog";
import { pickKeptPlan, planMerge } from "../merge";
import { moveClassExtraTopics, syncExtraTopicNames } from "./extraTopics";

const planSelect = {
  id: true,
  year: true,
  classroomId: true,
  subject: true,
  subjectId: true,
  curriculumLevelId: true,
  updatedAt: true,
  items: { select: { id: true, topic: true, unit: true, curriculumTopicId: true, doneDate: true, sessionId: true }, orderBy: { order: "asc" } },
} satisfies Prisma.LessonPlanSelect;

type Plan = Prisma.LessonPlanGetPayload<{ select: typeof planSelect }>;
type Subject = { id: string | null; name: string };
type Remap = Record<string, string | null>;

function groupPlans(plans: Plan[]) {
  const groups = new Map<string, Plan[]>();
  for (const plan of plans) {
    const key = `${plan.classroomId}|${plan.year}`;
    const group = groups.get(key) ?? [];
    group.push(plan);
    groups.set(key, group);
  }
  return groups.values();
}

async function combinePlans(tx: Prisma.TransactionClient, plans: Plan[], to: { id: string; name: string }, remap: Remap) {
  const kept = pickKeptPlan(plans);
  const curriculumLevelId = (kept.subjectId === to.id ? kept.curriculumLevelId : null)
    ?? plans.find((p) => p.subjectId === to.id && p.curriculumLevelId)?.curriculumLevelId ?? null;
  for (const drop of plans) {
    if (drop.id === kept.id) continue;
    const merge = planMerge(kept, drop);
    Object.assign(remap, merge.remap);
    for (const { id, ...data } of merge.done) {
      await tx.planItem.update({ where: { id }, data });
      const item = kept.items.find((i) => i.id === id);
      if (item) Object.assign(item, data);
    }
    await tx.lessonPlan.delete({ where: { id: drop.id } });
  }
  await tx.lessonPlan.update({ where: { id: kept.id }, data: { subject: to.name, subjectId: to.id, curriculumLevelId } });
  return plans.length - 1;
}

/** Ders adı değiştiğinde plan adları ve varsa eski yinelenen planlar birlikte düzeltilir. */
export async function syncPlanNames(ownerId: string, rename: CatalogRename, tx: Prisma.TransactionClient) {
  const to = rename.subject;
  const remap: Remap = {};
  if (!to) return remap;
  await syncExtraTopicNames(ownerId, to, tx);
  const plans = await tx.lessonPlan.findMany({
    where: { ownerId, OR: [{ subjectId: to.id }, { subject: to.name }] }, select: planSelect,
  });
  for (const group of groupPlans(plans)) {
    if (!group.some((p) => p.subjectId === to.id && p.subject !== to.name)) continue;
    if (group.some((p) => p.subjectId && p.subjectId !== to.id)) throw conflict("Hedef ad başka bir katalog dersinin planında kullanılıyor.");
    await combinePlans(tx, group, to, remap);
  }
  return remap;
}

/** Sınıf dersi değiştiğinde ilgili planları taşır ve değerlendirme bağları için eşleme döner. */
export async function moveClassPlans(ownerId: string, classroomId: string, from: Subject, to: { id: string; name: string }, tx: Prisma.TransactionClient) {
  await moveClassExtraTopics(ownerId, classroomId, from, to, tx);
  const plans = await tx.lessonPlan.findMany({
    where: { ownerId, classroomId, OR: [
      ...(from.id ? [{ subjectId: from.id }] : []),
      { subjectId: to.id },
      { subjectId: null, subject: { in: [from.name, to.name] } },
    ] },
    select: planSelect,
  });
  const remap: Remap = {};
  let moved = 0;
  let merged = 0;
  for (const group of groupPlans(plans)) {
    if (!group.some((p) => (from.id && p.subjectId === from.id) || (!p.subjectId && p.subject === from.name))) continue;
    const result = await combinePlans(tx, group, to, remap);
    if (result) merged += result;
    else moved++;
  }
  return { moved, merged, remap };
}
