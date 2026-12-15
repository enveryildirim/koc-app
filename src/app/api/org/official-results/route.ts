import { importOfficialResults, setOfficialResult } from "@/modules/enrollment/server";
import { accountOwnerOrThrow, requireCapability } from "@/modules/identity/server";
import { api, readForm } from "@/shared/http";

/** Resmî sınav sonuçlarını Excel'den aktarır: önce önizleme, sonra onayla kayıt. form: file, options */
export const POST = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "periodCourses");
  return importOfficialResults(ownerId, await readForm(req, 6));
});

/** Tek sonucu elle girer ya da siler. body: { academicYearId, term, studentId, subjectId, score: sayı | null | "clear" } */
export const PUT = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "periodCourses");
  return setOfficialResult(ownerId, await req.json());
});
