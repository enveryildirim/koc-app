import { adminOrThrow } from "@/modules/identity/server";
import { api } from "@/shared/http";
import { omrArchiveZip } from "@/shared/omr-archive";

/** Optik arşivini zip olarak indirir (platform yöneticisi). Sorgu: ?from=YYYY-AA-GG (isteğe bağlı) */
export const GET = api(async (req) => {
  await adminOrThrow();
  const from = new URL(req.url).searchParams.get("from") || undefined;
  const { stream, filename } = await omrArchiveZip(from);
  return new Response(stream, {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
});
