import { accountOwnerOrThrow } from "@/modules/identity/server";
import { saveScoreSettings } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/** Başarı skoru ayarlarını kaydeder (tamamını değiştirir). body: { settings } ya da { settings: null } (varsayılana dön). */
export const PUT = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  return { settings: await saveScoreSettings(ownerId, await req.json()) };
});
