import { api, created } from "@/shared/http";
import { ownerOrThrow, requireCapability } from "@/modules/identity/server";
import { addPeriodCourses } from "@/modules/schedule/server";

/** Öğrencilerin dönem derslerinden seçilenleri sınıfa ekler. Gövde: { classroomId, subjectIds } */
export const POST = api(async (req) => {
  const ownerId = await ownerOrThrow();
  await requireCapability(ownerId, "periodCourses");
  return created(await addPeriodCourses(ownerId, await req.json()));
});
