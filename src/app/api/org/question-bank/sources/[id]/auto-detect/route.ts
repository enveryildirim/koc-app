import { api, type Params } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { autoDetectStatus } from "@/modules/question-bank/server";

/** Soru bulucunun durumu ve sonucu (kesme ekranı yoklar); sonuç yoksa iş başlatılır. */
export const GET = api<Params<{ id: string }>>(async (_req, ctx) => {
  return autoDetectStatus(await ownerOrThrow(), (await ctx.params).id);
});
