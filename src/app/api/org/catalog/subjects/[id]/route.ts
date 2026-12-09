import { api, type Params } from "@/shared/http";
import { accountOwnerOrThrow } from "@/modules/identity/server";
import { deleteSubject } from "@/modules/catalog/server";
import { changeCatalogSubject } from "@/modules/school-administration/server";

/** Gövde: { name?, code?, kind? }. Ad değişirse bütün sınıf derslerine, programa, ödev, plan, soru ve müfredata yansır. */
export const PATCH = api<Params<{ id: string }>>(async (req, ctx) => {
  return changeCatalogSubject(await accountOwnerOrThrow(), (await ctx.params).id, await req.json());
});

export const DELETE = api<Params<{ id: string }>>(async (_req, ctx) => {
  await deleteSubject(await accountOwnerOrThrow(), (await ctx.params).id);
});
