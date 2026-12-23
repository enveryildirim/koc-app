import { api, created, type Params } from "@/shared/http";
import { actorOrThrow } from "@/modules/identity/server";
import { addHomeworkItem } from "@/modules/homework/server";

/** Ödevin yapılacaklar listesine madde ekler. Öğretmen yalnızca kendi dersinin ödevinde. */
export const POST = api<Params<{ id: string }>>(async (req, ctx) => {
  const a = await actorOrThrow();
  return created(await addHomeworkItem(a.ownerId, (await ctx.params).id, await req.json(), { teacherId: a.role === "TEACHER" ? a.teacherId : undefined }));
});
