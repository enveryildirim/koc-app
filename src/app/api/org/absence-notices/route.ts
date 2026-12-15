import { ownerOrThrow } from "@/modules/identity/server";
import { updateAbsenceNotice } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/** Veliye aynı gün devamsızlık bildirimi: bildirildi / geri al. Gövde biçimi: reporting > updateAbsenceNotice. */
export const POST = api(async (req) => {
  const ownerId = await ownerOrThrow();
  return updateAbsenceNotice(ownerId, await req.json());
});
