import { setSchoolGrade } from "@/modules/enrollment/server";
import { ownerOrThrow, requireCapability } from "@/modules/identity/server";
import { api } from "@/shared/http";

/** Okul not çizelgesi: tek notu yazar ya da siler. body: { termId, studentId, subjectId, field, value } */
export const PUT = api(async (req) => {
  const ownerId = await ownerOrThrow();
  await requireCapability(ownerId, "schoolRecords");
  return setSchoolGrade(ownerId, await req.json());
});
