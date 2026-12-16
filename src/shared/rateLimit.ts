/**
 * Bellek içi sabit pencereli istek sınırı. Uygulama tek kopya çalıştığı için (DEPLOY.md) süreç belleği yeterli;
 * yeniden başlatmada sayaçlar sıfırlanır. Birden fazla kopyaya geçilirse ortak bir depoya (ör. Redis) taşınmalı.
 */
type Bucket = { count: number; reset: number };
const buckets = new Map<string, Bucket>();
/** Sayaç sayısının üst sınırı; dolunca önce süresi geçenler, yetmezse en eski açılanlar silinir (bellek sınırsız büyümesin). */
export const MAX_BUCKETS = 50_000;
const SWEEP_MS = 10_000;
let sweptAt = 0;

/** `key` için pencere içindeki istek sayısını artırır. Sınır aşıldıysa ok=false ve kaç saniye sonra açılacağı. */
export function hit(key: string, limit: number, windowMs: number, now = Date.now()): { ok: boolean; retryAfter: number } {
  let b = buckets.get(key);
  if (!b || b.reset <= now) {
    if (!b && buckets.size >= MAX_BUCKETS) makeRoom(now);
    // Yeniden eklenen anahtar Map sırasında sona geçer: en eski açılan önde kalır
    buckets.delete(key);
    buckets.set(key, (b = { count: 0, reset: now + windowMs }));
  }
  b.count++;
  return { ok: b.count <= limit, retryAfter: Math.ceil((b.reset - now) / 1000) };
}

/**
 * Süresi geçen sayaçları siler (tam tarama en çok 10 saniyede bir: her istekte bütün haritayı dolaşmasın); yer yine
 * açılmazsa en eski açılan sayaçlar silinir. Silinen sayaç sıfırdan başlar: sınır kısa süre gevşer ama bellek sınırlı kalır.
 */
function makeRoom(now: number) {
  if (now - sweptAt >= SWEEP_MS || now < sweptAt) {
    sweptAt = now;
    for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
  }
  for (const k of buckets.keys()) {
    if (buckets.size < MAX_BUCKETS) break;
    buckets.delete(k);
  }
}

/**
 * İsteğin geldiği adres. X-Forwarded-For'daki **son** adres kullanılır: onu, uygulamanın önündeki vekil
 * (Dokploy'da Traefik) kendisi ekler; istemcinin başlığa yazdığı sahte adresler listenin başında kalır.
 * Uygulama tek vekil arkasında çalışır (DEPLOY.md); araya ikinci bir vekil girerse burası güncellenmeli.
 * Doğrudan erişimde başlık yoksa "local".
 */
export function clientIp(req: Request) {
  const last = req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return last || req.headers.get("x-real-ip") || "local";
}
