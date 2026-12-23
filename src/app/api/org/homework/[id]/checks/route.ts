import { api, type Params } from "@/shared/http";
import { actorOrThrow } from "@/modules/identity/server";
import { setHomeworkCheck } from "@/modules/homework/server";

/** Bir öğrencinin maddesini bitti / bitmedi işaretler. Öğretmen yalnızca kendi dersinin ödevinde. */
export const PATCH = api<Params<{ id: string }>>(async (req, ctx) => {
  const a = await actorOrThrow();
  await setHomeworkCheck(a.ownerId, (await ctx.params).id, await req.json(), { teacherId: a.role === "TEACHER" ? a.teacherId : undefined });
});
