import { api, type Params } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { restoreClassroom } from "@/modules/enrollment/server";

/** Arşivdeki sınıfı geri alır. */
export const POST = api<Params<{ id: string }>>(async (_req, ctx) => {
  await restoreClassroom(await ownerOrThrow(), (await ctx.params).id);
});
