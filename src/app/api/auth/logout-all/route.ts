import { revokeAllSessions } from "@/modules/identity/server";
import { seeOther } from "@/shared/http";

/** Bütün cihazlardaki oturumları kapatır (çalınan çerez dahil) ve açılış sayfasına döner. */
export async function POST() {
  await revokeAllSessions();
  return seeOther("/");
}
