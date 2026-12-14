import { createPeriodExam, previewPeriodExam } from "@/modules/exams/server";
import { ownerOrThrow } from "@/modules/identity/server";
import { api, created } from "@/shared/http";

export const POST = api(async (req) => {
  const ownerId = await ownerOrThrow();
  const input = await req.json();
  return input?.approval ? created(await createPeriodExam(ownerId, input)) : previewPeriodExam(ownerId, input);
});
