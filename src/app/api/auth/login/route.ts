import { api } from "@/shared/http";
import { tooMany } from "@/shared/errors";
import { clientIp, hit } from "@/shared/rateLimit";
import { login } from "@/modules/identity/server";

const WINDOW = 15 * 60_000;

/**
 * Şifre denemesi sınırı (15 dakikada): adres başına 30, aynı adresten aynı e-postaya 10, bir e-postaya bütün adreslerden 100.
 * E-posta sınırı adrese bağlı: başkası bir hesabı kendi adresinden deneyerek sahibini kilitleyemez; genel sınır dağıtık denemeyi yavaşlatır.
 */
export const POST = api(async (req) => {
  const body = await req.json();
  const email = String(body?.email ?? "").toLowerCase().trim();
  const ip = clientIp(req);
  for (const r of [hit(`login:ip:${ip}`, 30, WINDOW), hit(`login:email-ip:${email}:${ip}`, 10, WINDOW), hit(`login:email:${email}`, 100, WINDOW)]) {
    if (!r.ok) throw tooMany(r.retryAfter);
  }
  return login(body);
});
