import { api, type Params } from "@/shared/http";
import { accountOwnerOrThrow } from "@/modules/identity/server";
import { copyAcademicYearTemplates } from "@/modules/planning/server";

export const POST = api<Params<{ id: string }>>(async (req, ctx) => {
  const ownerId = await accountOwnerOrThrow();
  await copyAcademicYearTemplates(ownerId, (await ctx.params).id, await req.json());
});
