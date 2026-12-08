import { api, type Params } from "@/shared/http";
import { exportInstitution } from "@/modules/transfer/server";

/** Kurum paketi (zip). Sorgu: ?curriculum=1&questions=1&archived=1&sources=1 */
export const GET = api<Params<{ id: string }>>(async (req, ctx) => {
  const query = Object.fromEntries(new URL(req.url).searchParams);
  const { filename, bytes } = await exportInstitution((await ctx.params).id, query);
  return new Response(Buffer.from(bytes), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
});
