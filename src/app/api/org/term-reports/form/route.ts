import { accountOwnerOrThrow, requireCapability } from "@/modules/identity/server";
import { saveEvaluationFormConfig } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/** Değerlendirme formu kriterleri, 4 basamak etiketleri ve ek alan tanımları (yalnız kurum yöneticisi). */
export const PUT = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "parentReports");
  return saveEvaluationFormConfig(ownerId, await req.json());
});
