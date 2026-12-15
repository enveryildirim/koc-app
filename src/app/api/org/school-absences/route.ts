import { setSchoolAbsence } from "@/modules/enrollment/server";
import { ownerOrThrow, requireCapability } from "@/modules/identity/server";
import { api } from "@/shared/http";

/** Okul devamsızlığı: öğrencinin dönemlik özürlü ve özürsüz gün sayısı. body: { termId, studentId, excused, unexcused } */
export const PUT = api(async (req) => {
  const ownerId = await ownerOrThrow();
  await requireCapability(ownerId, "schoolRecords");
  return setSchoolAbsence(ownerId, await req.json());
});
