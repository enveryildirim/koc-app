import { APP_TIME_ZONE } from "@/shared/date";

/**
 * Sunucu açılışında bir kez çalışır.
 * - Sunucuyu uygulamanın saat diliminde çalıştırır: sunucu UTC'de (ör. bulut sunucusu) olsa da sayfalardaki saatler ve
 *   "bugün / bu hafta" hesapları İstanbul saatine göre olur. Farklı bir dilim gerekirse APP_TIME_ZONE ile değiştirilir.
 * - Üretimde AUTH_SECRET eksik ya da kısaysa sunucu açılmaz (oturumlar tahmin edilebilir bir anahtarla imzalanmasın).
 * - SENTRY_DSN tanımlıysa Bugsink / Sentry uyumlu hata takibini başlatır (kişisel veri kapalı).
 * - Ders kataloğuna bağlanmamış kayıt varsa bağlar, ardından soru havuzlarını arka planda toparlar (instrumentation-node.ts).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  process.env.TZ = process.env.APP_TIME_ZONE || APP_TIME_ZONE;
  // server.ts değil: bu dosya edge için de derlenir; config.ts hiçbir şey import etmez (crypto, prisma sızmaz)
  const { authConfigError } = await import("@/modules/identity/config");
  const err = authConfigError();
  if (err) {
    console.error(`[başlangıç] ${err}`);
    process.exit(1);
  }
  // Koşul derleyicinin edge çıktısından Node bağımlılıklarını ayıklaması için (Next.js önerisi)
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { initServerErrorTracking } = await import("@/shared/error-tracking-server");
    initServerErrorTracking();
    const { completeCatalog, tidyQuestionBanks } = await import("./instrumentation-node");
    await completeCatalog();
    // Sunucunun açılmasını bekletmez (görsel okuma uzun sürebilir)
    void tidyQuestionBanks();
  }
}

export async function onRequestError(
  err: unknown,
  request: { path: string; method: string },
  context: { routerKind: string; routePath: string; routeType: string },
) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { captureServerError } = await import("@/shared/error-tracking-server");
  captureServerError(err, request, context);
}
