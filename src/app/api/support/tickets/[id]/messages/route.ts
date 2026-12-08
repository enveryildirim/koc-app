import { api, created, type Params } from "@/shared/http";
import { replyAsRequester } from "@/modules/support/server";
import { readSupportForm } from "../../../form";

/** Kurum tarafı yanıtı (multipart): body, close?, images[]. */
export const POST = api<Params<{ id: string }>>(async (req, ctx) => {
  const { fields, images } = await readSupportForm(req, "message");
  return created(await replyAsRequester((await ctx.params).id, fields, images));
});
