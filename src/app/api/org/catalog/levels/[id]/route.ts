import { api, type Params } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { deleteLevel, updateLevel } from "@/modules/catalog/server";
import { propagateRename } from "../../propagate";

/** Gövde: { name?, code? }. Ad değişirse sınıflara, sorulara ve müfredata yansır. */
export const PATCH = api<Params<{ id: string }>>(async (req, ctx) => {
  const ownerId = await ownerOrThrow();
  const l = await updateLevel(ownerId, (await ctx.params).id, await req.json());
  if (l.renamed) await propagateRename(ownerId, { level: l.renamed });
  return { name: l.name, code: l.code };
});

export const DELETE = api<Params<{ id: string }>>(async (_req, ctx) => {
  await deleteLevel(await ownerOrThrow(), (await ctx.params).id);
});
