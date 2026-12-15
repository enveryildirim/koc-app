import { api, type Params } from "@/shared/http";
import { deleteInstitutionGroup, renameInstitutionGroup } from "@/modules/identity/server";

export const PATCH = api<Params<{ id: string }>>(async (req, ctx) => renameInstitutionGroup((await ctx.params).id, await req.json()));

/** Yalnızca birimi olmayan kurum silinir. */
export const DELETE = api<Params<{ id: string }>>(async (_req, ctx) => {
  await deleteInstitutionGroup((await ctx.params).id);
});
