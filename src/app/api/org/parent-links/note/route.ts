import { ownerOrThrow } from "@/modules/identity/server";
import { saveParentNote } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/** Veli karnesindeki öğretmen görüşünü kaydeder. body: { studentId, note } */
export const PUT = api(async (req) => {
  const ownerId = await ownerOrThrow();
  await saveParentNote(ownerId, await req.json());
  return { ok: true };
});
