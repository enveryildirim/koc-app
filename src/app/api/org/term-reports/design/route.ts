import { accountOwnerOrThrow, requireCapability } from "@/modules/identity/server";
import { saveTermReportDesign } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/** Karne tasarım ayarları: kalıp, renk, başlıklar, görünür bloklar ve imzalar (yalnız kurum yöneticisi). */
export const PUT = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "parentReports");
  return saveTermReportDesign(ownerId, await req.json());
});
