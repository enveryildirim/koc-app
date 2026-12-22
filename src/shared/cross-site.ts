/**
 * Başka siteden gönderilen değiştiren istekleri (CSRF) ayırır: giriş, çıkış, kurum API'si, giriş bağlantısı onayı.
 * Oturum çerezi SameSite=Lax olsa da giriş (çerez yokken) ve çıkış gibi istekler başka siteden tetiklenebilir; burada
 * tarayıcının bildirdiği kaynağa bakılır.
 * - `Sec-Fetch-Site` varsa yalnızca `same-origin` ve `none` (adres çubuğu, yer imi) kabul edilir.
 * - Yoksa (eski tarayıcı) `Origin` varsa isteğin adresiyle aynı olmalı; `Origin: null` reddedilir.
 * - İkisi de yoksa istek tarayıcıdan gelmiyordur (betik, sunucu); çerezle kimlik taşımaz, geçer.
 *
 * Denetim `shared/http > api` içinde ve `/o/[token]` rotasında yapılır. **Middleware'e taşınmamalı:** Next.js,
 * middleware'in eşleştiği isteklerin gövdesini kopyalar ve 10 MB'tan sonrasını atar; büyük yüklemeler (kaynak PDF'i,
 * kurum paketi) bozulur. MCP uç noktası ve OAuth rotaları kapsam dışıdır: başka uygulamalar çağırsın diye yapılmıştır,
 * kendi kaynak denetimleri vardır (src/mcp/endpoint.ts > acceptsMcpOrigin). Sunucu eylemlerini Next.js kendisi denetler.
 */
const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

export function crossSite(req: Request) {
  const site = req.headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";
  const origin = req.headers.get("origin");
  if (origin === null) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return !host || new URL(origin).host !== host;
  } catch {
    return true; // "null" ya da bozuk değer
  }
}

/** Reddedilmesi gereken istek: veri değiştiren yöntem ve başka site. */
export const crossSiteWrite = (req: Request) => !SAFE.has(req.method) && crossSite(req);
