import { api, type Params } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { deleteLevel } from "@/modules/catalog/server";
import { changeCatalogLevel } from "@/modules/school-administration/server";

/** Gövde: { name?, code? }. Ad değişirse sınıflara, sorulara ve müfredata yansır. */
export const PATCH = api<Params<{ id: string }>>(async (req, ctx) => {
  return changeCatalogLevel(await ownerOrThrow(), (await ctx.params).id, await req.json());
});

export const DELETE = api<Params<{ id: string }>>(async (_req, ctx) => {
  await deleteLevel(await ownerOrThrow(), (await ctx.params).id);
});
