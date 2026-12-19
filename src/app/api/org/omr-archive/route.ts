import { ownerOrThrow } from "@/modules/identity/server";
import { api, created, readForm } from "@/shared/http";
import { archiveOmrScan } from "@/shared/omr-archive";

/** Okutulan optik form görüntüsünü okuyucu iyileştirmesi için arşive koyar (90 gün). form: image, meta (JSON) */
export const POST = api(async (req) => {
  const ownerId = await ownerOrThrow();
  return created(await archiveOmrScan(ownerId, await readForm(req, 13)));
});
