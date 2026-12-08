import { api, type Params } from "@/shared/http";
import { accountOwnerOrThrow } from "@/modules/identity/server";
import { activateAcademicYear } from "@/modules/enrollment/server";

export const POST = api<Params<{ id: string }>>(async (_req, ctx) => {
  const ownerId = await accountOwnerOrThrow();
  const year = await activateAcademicYear(ownerId, (await ctx.params).id);
  return { id: year.id };
});
