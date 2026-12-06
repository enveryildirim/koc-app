import { api } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { deleteItems } from "@/modules/question-bank/server";

/** Toplu silme: { ids }. DELETE gövde taşımadığı için ayrı eylem adresi (bkz. ARCHITECTURE.md > REST). */
export const POST = api(async (req) => {
  const ownerId = await ownerOrThrow();
  return deleteItems(ownerId, await req.json());
});
