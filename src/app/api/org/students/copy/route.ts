import { copyStudents, studentsForCopy } from "@/modules/enrollment/server";
import { accountOwnerOrThrow, requireCopySource } from "@/modules/identity/server";
import { api } from "@/shared/http";

/** "Başka birimden ekle": aynı kurumdaki, yöneticisi olunan başka birimin öğrencileri. ?from=<birim> */
export const GET = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  const from = await requireCopySource(ownerId, new URL(req.url).searchParams.get("from"));
  return { students: await studentsForCopy(ownerId, from) };
});

/** Gövde: { from, studentIds, classroomId? } */
export const POST = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  const input = await req.json();
  const from = await requireCopySource(ownerId, input?.from);
  return copyStudents(ownerId, from, input);
});
