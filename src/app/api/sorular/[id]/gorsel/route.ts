import { api, type Params } from "@/shared/http";
import { getSession } from "@/modules/identity/server";
import { sharedQuestionImage } from "@/modules/question-bank/server";

export const GET = api<Params<{ id: string }>>(async (req, ctx) => {
  const f = await sharedQuestionImage(await getSession(), (await ctx.params).id, new URL(req.url).searchParams.get("gorunum") === "genel");
  return new Response(new Uint8Array(f.data), { headers: { "Content-Type": f.type, "Cache-Control": "private, no-store" } });
});
