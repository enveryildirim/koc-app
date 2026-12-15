import { activeAcademicYear, saveLevelDecisions } from "@/modules/enrollment/server";
import { ownerOrThrow, requireCapability } from "@/modules/identity/server";
import { notFound } from "@/shared/errors";
import { api } from "@/shared/http";

/** Aktif yılın seviye geçiş kararları (kurum yöneticisi ya da etüt mesulü). body: { decisions: [{ studentId, decision, suggested?, note? }] } */
export const PUT = api(async (req) => {
  const ownerId = await ownerOrThrow();
  await requireCapability(ownerId, "levelPromotion");
  const year = await activeAcademicYear(ownerId);
  if (!year) throw notFound("Aktif eğitim yılı yok.");
  return saveLevelDecisions(ownerId, year.id, await req.json());
});
