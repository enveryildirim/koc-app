import { deletePeriodExamDraft, savePeriodExamDraft } from "@/modules/exams/server";
import { ownerOrThrow, requireCapability } from "@/modules/identity/server";
import { conflict } from "@/shared/errors";
import { api } from "@/shared/http";

export const POST = api(async (req) => {
  const ownerId = await ownerOrThrow();
  await requireCapability(ownerId, "periodCourses");
  const input = await req.json();
  if (input?.institutionId !== ownerId) throw conflict("Kurum değişti. Deneme hazırlığını yeniden açın.");
  return savePeriodExamDraft(ownerId, input);
});

export const DELETE = api(async (req) => {
  const ownerId = await ownerOrThrow();
  await requireCapability(ownerId, "periodCourses");
  await deletePeriodExamDraft(ownerId, await req.json());
});
