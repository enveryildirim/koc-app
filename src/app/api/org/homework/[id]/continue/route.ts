import { api, created, type Params } from "@/shared/http";
import { actorOrThrow } from "@/modules/identity/server";
import { continueHomework } from "@/modules/homework/server";

/** İşi seçilen öğrenciler için yeni teslim gününe devam ettirir. Öğretmen yalnızca kendi dersinin ödevinde. */
export const POST = api<Params<{ id: string }>>(async (req, ctx) => {
  const a = await actorOrThrow();
  return created(await continueHomework(a.ownerId, (await ctx.params).id, await req.json(), { teacherId: a.role === "TEACHER" ? a.teacherId : undefined }));
});
