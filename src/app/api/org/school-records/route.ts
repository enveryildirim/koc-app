import { importSchoolRecords } from "@/modules/enrollment/server";
import { ownerOrThrow, requireCapability } from "@/modules/identity/server";
import { api, readForm } from "@/shared/http";

/** Okul notlarını ya da okul devamsızlığını Excel'den aktarır: önce önizleme, sonra onayla kayıt. form: file, options */
export const POST = api(async (req) => {
  const ownerId = await ownerOrThrow();
  await requireCapability(ownerId, "schoolRecords");
  return importSchoolRecords(ownerId, await readForm(req, 6));
});
