import { periodExamCandidates } from "@/modules/exams/server";
import { ownerOrThrow, requireCapability } from "@/modules/identity/server";
import { api } from "@/shared/http";

export const GET = api(async (req) => {
  const ownerId = await ownerOrThrow();
  await requireCapability(ownerId, "periodCourses");
  return periodExamCandidates(ownerId, Object.fromEntries(new URL(req.url).searchParams));
});
