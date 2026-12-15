import { importPeriodCourses } from "@/modules/enrollment/server";
import { accountOwnerOrThrow, requirePeriodExamPreparation } from "@/modules/identity/server";
import { api, readForm } from "@/shared/http";

export const POST = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requirePeriodExamPreparation(ownerId);
  return importPeriodCourses(ownerId, await readForm(req, 6));
});
