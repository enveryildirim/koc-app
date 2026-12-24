import { api, created } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { createPracticeBundle } from "@/modules/exams/server";

/** Çalışma kağıdı ve tekrar denemesini tek işlemde oluşturur. */
export const POST = api(async (req) => {
  const ownerId = await ownerOrThrow();
  return created(await createPracticeBundle(ownerId, await req.json()));
});
