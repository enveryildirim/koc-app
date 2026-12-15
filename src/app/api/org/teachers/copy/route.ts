import { accountOwnerOrThrow, requireCopySource } from "@/modules/identity/server";
import { copyTeachers, teachersForCopy } from "@/modules/schedule/server";
import { api } from "@/shared/http";

/** "Başka birimden ekle": aynı kurumdaki, yöneticisi olunan başka birimin öğretmen ve etüt mesulleri. ?from=<birim> */
export const GET = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  const from = await requireCopySource(ownerId, new URL(req.url).searchParams.get("from"));
  return { people: await teachersForCopy(ownerId, from) };
});

/** Gövde: { from, teacherIds } */
export const POST = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  const input = await req.json();
  const from = await requireCopySource(ownerId, input?.from);
  return copyTeachers(ownerId, from, input);
});
