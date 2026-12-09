import { NextResponse } from "next/server";
import { getSession, signInWithAccessLink } from "@/modules/identity/server";
import { seeOther } from "@/shared/http";

type Ctx = { params: Promise<{ token: string }> };

/** Öğretmen kendi ekranına, etüt mesulü (hesabı açılmamışsa, geçiş dönemi) kurum paneline gider. */
const signIn = async (token: string) => {
  const role = await signInWithAccessLink(token);
  return seeOther(!role ? "/giris?link=gecersiz" : role === "MENTOR" ? "/kurum" : "/ogretmen");
};

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Kişisel giriş linki: oturum açar ve öğretmen ekranına yönlendirir. Geçersizse giriş sayfasına.
 * Tarayıcıda kurum hesabı oturumu açıksa sessizce üzerine yazılmaz (biri kendi linkini gönderip hesabı değiştiremesin):
 * önce onay sorulur, onay POST ile gelir.
 */
export async function GET(req: Request, ctx: Ctx) {
  const { token } = await ctx.params;
  const s = await getSession();
  if (!s?.account) return signIn(token);
  const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Giriş linki</title>
<style>body{font-family:system-ui,sans-serif;max-width:28rem;margin:4rem auto;padding:0 1rem;color:#222}button,a{font:inherit;padding:.5rem 1rem;border-radius:.375rem;margin-right:.5rem}button{background:#222;color:#fff;border:0;cursor:pointer}a{color:#222;border:1px solid #ccc;text-decoration:none;display:inline-block}</style></head>
<body><h1 style="font-size:1.25rem">Öğretmen linkiyle giriş</h1>
<p>Bu tarayıcıda <b>${escape(s.account.email)}</b> hesabıyla oturum açık. Linkle devam ederseniz bu oturum kapanır ve öğretmen ekranı açılır.</p>
<form method="post"><button type="submit">Linkle devam et</button><a href="/kurum">Vazgeç</a></form></body></html>`;
  return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY" } });
}

/** Onaylanan giriş. Yalnızca aynı siteden gönderilen form kabul edilir. */
export async function POST(req: Request, ctx: Ctx) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origin && (!host || new URL(origin).host !== host)) return new NextResponse("Geçersiz istek.", { status: 403 });
  return signIn((await ctx.params).token);
}
