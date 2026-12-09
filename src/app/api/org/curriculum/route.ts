import { api } from "@/shared/http";
import { accountOwnerOrThrow } from "@/modules/identity/server";
import { removeCurriculumSet, storeCurriculumSet } from "@/modules/school-administration/server";

export const PUT = api(async (req) => storeCurriculumSet(await accountOwnerOrThrow(), await req.json()));

export const DELETE = api(async (req) => {
  const q = new URL(req.url).searchParams;
  return removeCurriculumSet(await accountOwnerOrThrow(), { subject: q.get("subject"), grade: q.get("grade") });
});
