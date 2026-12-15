import { importWrittenResults } from "@/modules/assessment/server";
import { ownerOrThrow, requireCapability } from "@/modules/identity/server";
import { api, readForm } from "@/shared/http";

/** Yazılı (tahriri) sonuçlarını Excel'den aktarır: önce önizleme, sonra onayla yeni yazılı değerlendirme. form: file, options */
export const POST = api(async (req) => {
  const ownerId = await ownerOrThrow();
  await requireCapability(ownerId, "assessments");
  return importWrittenResults(ownerId, await readForm(req, 6));
});
