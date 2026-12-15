import { copyPeriodExamToDraft, updatePeriodExamDetails } from "@/modules/exams/server";
import { accountOwnerOrThrow, ownerOrThrow, requireCapability } from "@/modules/identity/server";
import { api, type Params } from "@/shared/http";

export const POST = api<Params<{ id: string }>>(async (_req, ctx) => {
  const ownerId = await ownerOrThrow();
  await requireCapability(ownerId, "periodCourses");
  return copyPeriodExamToDraft(ownerId, (await ctx.params).id);
});

export const PATCH = api<Params<{ id: string }>>(async (req, ctx) =>
  updatePeriodExamDetails(await accountOwnerOrThrow(), (await ctx.params).id, await req.json()));
