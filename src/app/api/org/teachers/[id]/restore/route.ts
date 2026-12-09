import { api, type Params } from "@/shared/http";
import { accountOwnerOrThrow } from "@/modules/identity/server";
import { restoreTeacher } from "@/modules/schedule/server";

/** Arşivdeki öğretmeni geri alır. */
export const POST = api<Params<{ id: string }>>(async (_req, ctx) => {
  await restoreTeacher(await accountOwnerOrThrow(), (await ctx.params).id);
});
