import { createHash } from "node:crypto";
import { api, readJson } from "@/shared/http";
import { invalid, tooMany } from "@/shared/errors";
import { clientIp, hit } from "@/shared/rateLimit";
import { login } from "@/modules/identity/server";

const WINDOW = 15 * 60_000;

/**
 * Şifre denemesi sınırı (15 dakikada): adres başına 30, aynı adresten aynı e-postaya 10, bir e-postaya bütün adreslerden 100.
 * E-posta sınırı adrese bağlı: başkası bir hesabı kendi adresinden deneyerek sahibini kilitleyemez; genel sınır dağıtık denemeyi yavaşlatır.
 * Gövde 16 KB ile sınırlı; adres sınırı aşılınca e-posta sayaçları hiç açılmaz ve e-posta sayaç anahtarına özeti
 * olarak girer: kimliği doğrulanmamış istekler sayaç belleğine istedikleri boyutta metin bırakamasın.
 * Gövde yalnız `application/json` kabul edilir: başka bir sitedeki form (text/plain) giriş isteği gönderemez
 * (giriş CSRF'i; ayrıca middleware başka siteden gelen isteği reddeder).
 */
export const POST = api(async (req) => {
  if (!/^application\/json\b/i.test(req.headers.get("content-type") ?? "")) throw invalid("İstek biçimi geçersiz.");
  const body = (await readJson(req)) as { email?: unknown } | null;
  const email = String(body?.email ?? "").toLowerCase().trim();
  const ip = clientIp(req);
  const byIp = hit(`login:ip:${ip}`, 30, WINDOW);
  if (!byIp.ok) throw tooMany(byIp.retryAfter);
  const key = createHash("sha256").update(email).digest("base64url");
  for (const r of [hit(`login:email-ip:${key}:${ip}`, 10, WINDOW), hit(`login:email:${key}`, 100, WINDOW)]) {
    if (!r.ok) throw tooMany(r.retryAfter);
  }
  return login(body);
});
