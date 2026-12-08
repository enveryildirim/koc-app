import { readForm } from "@/shared/http";
import { tooMany } from "@/shared/errors";
import { clientIp, hit } from "@/shared/rateLimit";
import { SUPPORT_LIMITS } from "@/modules/support";

/**
 * Destek formu (multipart): metin alanları + `images` dosyaları. Kurum tarafında adres başına yazma sınırı (saatte 60 mesaj,
 * 20 yeni talep): talepler platform yöneticisinin gelen kutusuna düşer, otomatik doldurulmamalı. Yönetici yanıtı ("admin") sınırsız.
 */
export async function readSupportForm(req: Request, kind: "ticket" | "message" | "admin") {
  if (kind !== "admin") {
    const r = hit(`support:${kind}:${clientIp(req)}`, kind === "ticket" ? 20 : 60, 60 * 60_000);
    if (!r.ok) throw tooMany(r.retryAfter);
  }
  const form = await readForm(req, SUPPORT_LIMITS.requestMB);
  const fields = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string"));
  const images = await Promise.all(form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0)
    .map(async (f) => new Uint8Array(await f.arrayBuffer())));
  return { fields, images };
}
