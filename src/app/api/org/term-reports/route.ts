import { ownerOrThrow, requireCapability } from "@/modules/identity/server";
import { saveTermReportNote } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/** Dönem karnesi: adab notu, eski görüş, çok maddeli değerlendirme dereceleri ve öğrenciye özel ek alanlar. */
export const PUT = api(async (req) => {
  const ownerId = await ownerOrThrow();
  await requireCapability(ownerId, "parentReports");
  return saveTermReportNote(ownerId, await req.json());
});
