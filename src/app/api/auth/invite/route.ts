import { api, readJson } from "@/shared/http";
import { tooMany } from "@/shared/errors";
import { clientIp, hit } from "@/shared/rateLimit";
import { acceptInvite } from "@/modules/identity/server";

/** Davetle şifre belirleme. Gövde: { token, password }. Adres başına 15 dakikada 20 deneme. */
export const POST = api(async (req) => {
  const r = hit(`invite:ip:${clientIp(req)}`, 20, 15 * 60_000);
  if (!r.ok) throw tooMany(r.retryAfter);
  return acceptInvite(await readJson(req).catch((e) => {
    if (e instanceof SyntaxError) return {};
    throw e;
  }));
});
