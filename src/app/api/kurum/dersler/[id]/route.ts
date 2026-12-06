import { api, type Params } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { deleteCourse, updateCourse } from "@/modules/schedule/server";
import { moveClassHomework } from "@/modules/homework/server";
import { moveClassPlans } from "@/modules/planning/server";
import { relinkPlanItems } from "@/modules/assessment/server";

/**
 * Gövde: { name?, kind?, teacherId?, external? }. Ders başka bir katalog dersine geçerse sınıfın o dersteki ödevleri ve yıllık
 * planları da geçer (yeni derste aynı yılın planı varsa ikisi birleşir; silinen satırlara bağlı değerlendirmeler kalan satıra geçer).
 */
export const PATCH = api<Params<{ id: string }>>(async (req, ctx) => {
  const ownerId = await ownerOrThrow();
  const { switched } = await updateCourse(ownerId, (await ctx.params).id, await req.json());
  if (!switched) return {};
  const homework = await moveClassHomework(ownerId, switched.classroomId, switched.from, switched.to);
  const { remap, ...plans } = await moveClassPlans(ownerId, switched.classroomId, switched.from, switched.to);
  await relinkPlanItems(ownerId, remap);
  return { homework, plans };
});

export const DELETE = api<Params<{ id: string }>>(async (_req, ctx) => {
  await deleteCourse(await ownerOrThrow(), (await ctx.params).id);
});
