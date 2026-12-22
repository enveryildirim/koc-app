import { api, type Params } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { retryAutoDetect } from "@/modules/question-bank/server";

/** Başarısız olan soru bulucuyu yeniden dener; yeni durumu döner. */
export const POST = api<Params<{ id: string }>>(async (_req, ctx) => {
  return retryAutoDetect(await ownerOrThrow(), (await ctx.params).id);
});
