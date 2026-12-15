import { ownerOrThrow, requireCapability } from "@/modules/identity/server";
import { saveTermReportNote } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/** Devre karnesi: adab notu ve hoca görüşü (kurum yöneticisi ya da etüt mesulü). body: { termId, studentId, conduct, comment } */
export const PUT = api(async (req) => {
  const ownerId = await ownerOrThrow();
  await requireCapability(ownerId, "levelPromotion");
  return saveTermReportNote(ownerId, await req.json());
});
