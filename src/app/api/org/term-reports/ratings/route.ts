import { ownerOrThrow, requireCapability } from "@/modules/identity/server";
import { bulkSaveRatings } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/** Dönem karnesi: sınıfta toplu değerlendirme derecesi güncelleme (kurum yöneticisi ya da etüt mesulü). */
export const PUT = api(async (req) => {
  const ownerId = await ownerOrThrow();
  await requireCapability(ownerId, "parentReports");
  return bulkSaveRatings(ownerId, await req.json());
});
