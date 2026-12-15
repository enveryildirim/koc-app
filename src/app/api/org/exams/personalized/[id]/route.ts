import { copyPeriodExamToDraft, updatePeriodExamDetails } from "@/modules/exams/server";
import { accountOwnerOrThrow, ownerOrThrow, requirePeriodExamPreparation } from "@/modules/identity/server";
import { api, type Params } from "@/shared/http";

export const POST = api<Params<{ id: string }>>(async (_req, ctx) => {
  const ownerId = await ownerOrThrow();
  await requirePeriodExamPreparation(ownerId);
  return copyPeriodExamToDraft(ownerId, (await ctx.params).id);
});

export const PATCH = api<Params<{ id: string }>>(async (req, ctx) =>
  updatePeriodExamDetails(await accountOwnerOrThrow(), (await ctx.params).id, await req.json()));
