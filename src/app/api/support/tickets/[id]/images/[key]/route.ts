import { api, type Params } from "@/shared/http";
import { ticketImage } from "@/modules/support/server";

/** Talepteki ekran görüntüsü (talebi görebilen kurum hesabı ya da platform yöneticisi). */
export const GET = api<Params<{ id: string; key: string }>>(async (_req, ctx) => {
  const { id, key } = await ctx.params;
  const f = await ticketImage(id, key);
  return new Response(new Uint8Array(f.data), { headers: { "Content-Type": f.type, "Cache-Control": "private, max-age=86400, immutable" } });
});
