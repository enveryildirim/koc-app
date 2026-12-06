import { api, type Params } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { restoreCourse } from "@/modules/schedule/server";

/** Arşivdeki dersi geri alır. */
export const POST = api<Params<{ id: string }>>(async (_req, ctx) => {
  await restoreCourse(await ownerOrThrow(), (await ctx.params).id);
});
