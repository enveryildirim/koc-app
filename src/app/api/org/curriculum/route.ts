import { api } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { removeCurriculumSet, storeCurriculumSet } from "@/modules/school-administration/server";

export const PUT = api(async (req) => storeCurriculumSet(await ownerOrThrow(), await req.json()));

export const DELETE = api(async (req) => {
  const q = new URL(req.url).searchParams;
  return removeCurriculumSet(await ownerOrThrow(), { subject: q.get("subject"), grade: q.get("grade") });
});
