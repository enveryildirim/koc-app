import { revokeAllSessions } from "@/modules/identity/server";
import { api, seeOther } from "@/shared/http";

/** Bütün cihazlardaki oturumları (çalınan çerez dahil) ve yapay zekâ bağlantılarını kapatır, açılış sayfasına döner. */
export const POST = api(async () => {
  await revokeAllSessions();
  return seeOther("/");
});
