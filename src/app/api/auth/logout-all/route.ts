import { revokeAllSessions } from "@/modules/identity/server";
import { seeOther } from "@/shared/http";

/** Bütün cihazlardaki oturumları (çalınan çerez dahil) ve yapay zekâ bağlantılarını kapatır, açılış sayfasına döner. */
export async function POST() {
  await revokeAllSessions();
  return seeOther("/");
}
