import { actorOrThrow } from "@/modules/identity/server";
import { readTermReportLogo } from "@/modules/reporting/server";
import { api, type Params } from "@/shared/http";

/** Birimin güncel karne logosu (oturum sahibi aynı birimde olmalı). */
export const GET = api<Params<{ key: string }>>(async (_req, ctx) => {
  const actor = await actorOrThrow();
  const { key } = await ctx.params;
  const f = await readTermReportLogo(actor.ownerId, key);
  return new Response(new Uint8Array(f.data), {
    headers: { "Content-Type": f.type, "Cache-Control": "private, max-age=86400, immutable" },
  });
});
