import { deleteAcademicYear } from "@/modules/enrollment/server";
import { accountOwnerOrThrow } from "@/modules/identity/server";
import { api, type Params } from "@/shared/http";

export const DELETE = api<Params<{ id: string }>>(async (_req, ctx) => {
  const ownerId = await accountOwnerOrThrow();
  await deleteAcademicYear(ownerId, (await ctx.params).id);
});
