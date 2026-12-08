import { api, type Params } from "@/shared/http";
import { accountOwnerOrThrow } from "@/modules/identity/server";
import { saveAcademicYearTransfer } from "@/modules/enrollment/server";

export const PUT = api<Params<{ id: string }>>(async (req, ctx) => {
  const ownerId = await accountOwnerOrThrow();
  return saveAcademicYearTransfer(ownerId, (await ctx.params).id, await req.json());
});
