import { NextResponse } from "next/server";
import { accessLinkTarget, getSession, signInWithAccessLink } from "@/modules/identity/server";
import { crossSiteWrite } from "@/shared/cross-site";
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
 * Tarayıcıda başka bir oturum (kurum hesabı ya da başka bir kişinin linki) açıksa sessizce üzerine yazılmaz (biri kendi
 * linkini gönderip oturumu değiştiremesin): önce onay sorulur, onay POST ile gelir. Aynı link onaysız açılır.
 */
export async function GET(req: Request, ctx: Ctx) {
  const { token } = await ctx.params;
  const s = await getSession();
  if (!s) return signIn(token);
  const target = await accessLinkTarget(token);
  if (!target) return seeOther("/giris?link=gecersiz");
  if (s.staff?.linkId === target.linkId) return signIn(token);
  const current = s.account ? `<b>${escape(s.account.email)}</b> hesabıyla` : `<b>${escape(s.staff.name)}</b> adına`;
  const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Giriş linki</title>
<style>body{font-family:system-ui,sans-serif;max-width:28rem;margin:4rem auto;padding:0 1rem;color:#222}button,a{font:inherit;padding:.5rem 1rem;border-radius:.375rem;margin-right:.5rem}button{background:#222;color:#fff;border:0;cursor:pointer}a{color:#222;border:1px solid #ccc;text-decoration:none;display:inline-block}</style></head>
<body><h1 style="font-size:1.25rem">Kişisel linkle giriş</h1>
<p>Bu tarayıcıda ${current} oturum açık. Devam ederseniz bu oturum kapanır ve <b>${escape(target.unit)}</b> biriminde <b>${escape(target.name)}</b> olarak girilir.</p>
<form method="post"><button type="submit">Linkle devam et</button><a href="${s.staff?.role === "TEACHER" ? "/ogretmen" : "/kurum"}">Vazgeç</a></form></body></html>`;
  return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY" } });
}

/** Onaylanan giriş. Yalnızca aynı siteden gönderilen form kabul edilir. */
export async function POST(req: Request, ctx: Ctx) {
  if (crossSiteWrite(req)) return new NextResponse("Geçersiz istek.", { status: 403 });
  return signIn((await ctx.params).token);
}
