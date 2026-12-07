/**
 * Bellek içi sabit pencereli istek sınırı. Uygulama tek kopya çalıştığı için (DEPLOY.md) süreç belleği yeterli;
 * yeniden başlatmada sayaçlar sıfırlanır. Birden fazla kopyaya geçilirse ortak bir depoya (ör. Redis) taşınmalı.
 */
type Bucket = { count: number; reset: number };
const buckets = new Map<string, Bucket>();

/** `key` için pencere içindeki istek sayısını artırır. Sınır aşıldıysa ok=false ve kaç saniye sonra açılacağı. */
export function hit(key: string, limit: number, windowMs: number, now = Date.now()): { ok: boolean; retryAfter: number } {
  if (buckets.size > 10_000) for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
  let b = buckets.get(key);
  if (!b || b.reset <= now) buckets.set(key, (b = { count: 0, reset: now + windowMs }));
  b.count++;
  return { ok: b.count <= limit, retryAfter: Math.ceil((b.reset - now) / 1000) };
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
