import { accountOwnerOrThrow, requireCapability } from "@/modules/identity/server";
import { saveAbsenceLimits } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/** Okul devamsızlık sınırı (yıllık gün) ve uyarı. body: { unexcused, total, warnWithin } */
export const PUT = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "schoolRecords");
  return { settings: await saveAbsenceLimits(ownerId, await req.json()) };
});
