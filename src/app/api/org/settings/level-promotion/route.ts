import { accountOwnerOrThrow, requireCapability } from "@/modules/identity/server";
import { savePromotionSettings } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/** Seviye geçiş önerisinin eşikleri. body: { minAttendance, minOral, minMemorization } */
export const PUT = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "levelPromotion");
  return { settings: await savePromotionSettings(ownerId, await req.json()) };
});
