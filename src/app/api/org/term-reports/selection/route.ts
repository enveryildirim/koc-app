import { ownerOrThrow, requireCapability } from "@/modules/identity/server";
import { saveTermReportSelection } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/** Dönemlik içerik seçimi ve grup bazlı ek alan değerleri (yönetici ya da etüt mesulü). */
export const PUT = api(async (req) => {
  const ownerId = await ownerOrThrow();
  await requireCapability(ownerId, "parentReports");
  return saveTermReportSelection(ownerId, await req.json());
});
