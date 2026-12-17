import { api, type Params } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { setExamPrintSettings } from "@/modules/exams/server";

/** Kitapçık baskı ayarları (yazı boyutu, Arapça ölçeği, yoğunluk, söz, kapak). */
export const PUT = api<Params<{ id: string }>>(async (req, ctx) => {
  await setExamPrintSettings(await ownerOrThrow(), (await ctx.params).id, await req.json());
});
