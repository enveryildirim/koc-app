import { NextResponse, type NextRequest } from "next/server";

/**
 * Başka siteden gönderilen değiştiren istekleri (CSRF) reddeder: giriş, çıkış, kurum API'si, giriş bağlantısı onayı.
 * Oturum çerezi SameSite=Lax olsa da giriş (çerez yokken) ve çıkış gibi istekler başka siteden tetiklenebilir; burada
 * tarayıcının bildirdiği kaynağa bakılır.
 * - `Sec-Fetch-Site` varsa yalnızca `same-origin` ve `none` (adres çubuğu, yer imi) kabul edilir.
 * - Yoksa (eski tarayıcı) `Origin` varsa isteğin adresiyle aynı olmalı; `Origin: null` reddedilir.
 * - İkisi de yoksa istek tarayıcıdan gelmiyordur (betik, sunucu); çerezle kimlik taşımaz, geçer.
 * MCP uç noktası ve OAuth rotaları kapsam dışıdır: başka uygulamalar tarafından çağrılmak üzere yapılmıştır ve kendi
 * kaynak denetimleri vardır (src/mcp/endpoint.ts > acceptsMcpOrigin).
 * Sunucu eylemlerinin (server action) kaynak denetimini Next.js kendisi yapar.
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

export function middleware(req: NextRequest) {
  if (SAFE.has(req.method) || req.nextUrl.pathname.startsWith("/api/mcp")) return NextResponse.next();
  if (crossSite(req)) return NextResponse.json({ error: "Bu istek başka bir siteden gönderilemez." }, { status: 403 });
  return NextResponse.next();
}

export const config = { matcher: ["/api/:path*", "/o/:path*"] };
