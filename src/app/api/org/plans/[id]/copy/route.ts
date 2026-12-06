import { api, type Params } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { copyPlan } from "@/modules/planning/server";

export const POST = api<Params<{ id: string }>>(async (req, ctx) => {
  const ownerId = await ownerOrThrow();
  return copyPlan(ownerId, (await ctx.params).id, await req.json());
});
