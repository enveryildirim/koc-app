import { importPriorCredits, setPriorCredit } from "@/modules/enrollment/server";
import { accountOwnerOrThrow, requireCapability } from "@/modules/identity/server";
import { api, readForm } from "@/shared/http";

/** Önceki kredileri Excel'den aktarır: önce önizleme, sonra onayla kayıt. form: file, options */
export const POST = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "periodCourses");
  return importPriorCredits(ownerId, await readForm(req, 6));
});

/** Tek öğrencinin önceki kredisi. body: { studentId, priorCredit: sayı | null } */
export const PUT = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "periodCourses");
  return setPriorCredit(ownerId, await req.json());
});
