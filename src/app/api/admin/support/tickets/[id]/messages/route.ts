import { api, created, type Params } from "@/shared/http";
import { replyAsAdmin } from "@/modules/support/server";
import { readSupportForm } from "@/app/api/support/form";

/** Platform yöneticisinin yanıtı (multipart): body, close?, images[]. */
export const POST = api<Params<{ id: string }>>(async (req, ctx) => {
  const { fields, images } = await readSupportForm(req, "admin");
  return created(await replyAsAdmin((await ctx.params).id, fields, images));
});
