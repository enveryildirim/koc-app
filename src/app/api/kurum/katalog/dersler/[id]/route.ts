import { api, type Params } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { deleteSubject, updateSubject } from "@/modules/catalog/server";
import { propagateRename } from "../../propagate";

/** Gövde: { name?, code?, kind? }. Ad değişirse bütün sınıf derslerine, programa, ödev, plan, soru ve müfredata yansır. */
export const PATCH = api<Params<{ id: string }>>(async (req, ctx) => {
  const ownerId = await ownerOrThrow();
  const s = await updateSubject(ownerId, (await ctx.params).id, await req.json());
  if (s.renamed) await propagateRename(ownerId, { subject: s.renamed });
  return { name: s.name, code: s.code };
});

export const DELETE = api<Params<{ id: string }>>(async (_req, ctx) => {
  await deleteSubject(await ownerOrThrow(), (await ctx.params).id);
});
