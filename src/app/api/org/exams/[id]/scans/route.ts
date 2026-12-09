import { ownerOrThrow } from "@/modules/identity/server";
import { saveScannedResults } from "@/modules/exams/server";
import { api, type Params } from "@/shared/http";

export const POST = api<Params<{ id: string }>>(async (req, ctx) => {
  const ownerId = await ownerOrThrow();
  return saveScannedResults(ownerId, (await ctx.params).id, await req.json());
});
