import { api, type Params } from "@/shared/http";
import { actorOrThrow } from "@/modules/identity/server";
import { importAssessmentScores } from "@/modules/assessment/server";

export const POST = api<Params<{ id: string }>>(async (req, ctx) => {
  const actor = await actorOrThrow();
  return importAssessmentScores(actor.ownerId, (await ctx.params).id, await req.json(), {
    teacherId: actor.role === "TEACHER" ? actor.teacherId : undefined,
  });
});
