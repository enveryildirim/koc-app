import { periodExamCandidates } from "@/modules/exams/server";
import { ownerOrThrow, requirePeriodExamPreparation } from "@/modules/identity/server";
import { api } from "@/shared/http";

export const GET = api(async (req) => {
  const ownerId = await ownerOrThrow();
  await requirePeriodExamPreparation(ownerId);
  return periodExamCandidates(ownerId, Object.fromEntries(new URL(req.url).searchParams));
});
