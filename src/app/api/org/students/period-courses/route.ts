import { importPeriodCourses } from "@/modules/enrollment/server";
import { accountOwnerOrThrow, requireCapability } from "@/modules/identity/server";
import { api, readForm } from "@/shared/http";

export const POST = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "periodCourses");
  return importPeriodCourses(ownerId, await readForm(req, 6));
});
