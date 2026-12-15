import { accountOwnerOrThrow, requireCapability } from "@/modules/identity/server";
import { saveReadinessSettings } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/** Hazırlık matrisinin eşikleri (açık lise). body: { ready, pass } */
export const PUT = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "readiness");
  return { thresholds: await saveReadinessSettings(ownerId, await req.json()) };
});
