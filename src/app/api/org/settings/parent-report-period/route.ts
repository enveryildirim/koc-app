import { accountOwnerOrThrow, requireCapability } from "@/modules/identity/server";
import { saveReportPeriod } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/** Veli raporunun sıklığı (birim ayarı). body: { period: "WEEKLY" | "HALF_WEEK" | "BIWEEKLY" } */
export const PUT = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "parentReports");
  return { period: await saveReportPeriod(ownerId, await req.json()) };
});
