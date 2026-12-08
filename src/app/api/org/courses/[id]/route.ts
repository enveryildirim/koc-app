import { api, type Params } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { changeClassCourse, removeClassCourse } from "@/modules/school-administration/server";

/**
 * Gövde: { name?, kind?, teacherId?, external? }. Ders başka bir katalog dersine geçerse sınıfın o dersteki ödevleri ve yıllık
 * planları da geçer (yeni derste aynı yılın planı varsa ikisi birleşir; silinen satırlara bağlı değerlendirmeler kalan satıra geçer).
 */
export const PATCH = api<Params<{ id: string }>>(async (req, ctx) => {
  return changeClassCourse(await ownerOrThrow(), (await ctx.params).id, await req.json());
});

/** Değerlendirmesi olan ders silinmez, arşivlenir. Dönen: { archived } */
export const DELETE = api<Params<{ id: string }>>(async (_req, ctx) => {
  return removeClassCourse(await ownerOrThrow(), (await ctx.params).id);
});
