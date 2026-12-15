import { createPeriodExam, previewPeriodExam } from "@/modules/exams/server";
import { ownerOrThrow, requirePeriodExamPreparation } from "@/modules/identity/server";
import { api, created } from "@/shared/http";
import { conflict } from "@/shared/errors";

export const POST = api(async (req) => {
  const ownerId = await ownerOrThrow();
  await requirePeriodExamPreparation(ownerId);
  const input = await req.json();
  if (input?.institutionId !== ownerId) throw conflict("Kurum değişti. Deneme hazırlığını yeniden açın.");
  return input?.approval ? created(await createPeriodExam(ownerId, input)) : previewPeriodExam(ownerId, input);
});
