import { ownerOrThrow } from "@/modules/identity/server";
import { saveScoreSettings } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/** Başarı skoru ayarlarını kaydeder (tamamını değiştirir). body: { settings } ya da { settings: null } (varsayılana dön). */
export const PUT = api(async (req) => {
  const ownerId = await ownerOrThrow();
  const { settings } = await req.json();
  return { settings: await saveScoreSettings(ownerId, settings ?? null) };
});
