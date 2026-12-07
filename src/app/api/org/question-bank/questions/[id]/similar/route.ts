import { api, type Params } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { similarForItem } from "@/modules/question-bank/server";
import { bankUsage } from "@/modules/exams/server";

/**
 * Sorunun havuzdaki benzerleri (Aynı soru / Benzer soru): soru ayrıntısı paneli.
 * `used`: benzer soru bir sınavda ya da çalışma kağıdında kullanıldı (panel o soruyu silmeyi önermez, arşivi önerir).
 */
export const GET = api<Params<{ id: string }>>(async (_req, ctx) => {
  const ownerId = await ownerOrThrow();
  const [similar, usage] = await Promise.all([similarForItem(ownerId, (await ctx.params).id), bankUsage(ownerId)]);
  return { similar: similar.map((s) => ({ ...s, used: !!usage.usage[s.id] })) };
});
