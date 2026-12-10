import { api, type Params } from "@/shared/http";
import { accountOwnerOrThrow, revokeApiKey } from "@/modules/identity/server";
import { requireKeyManagementOrigin } from "../browser-origin";

/** Anahtarı iptal et (silinmez; listede "iptal edildi" görünür). */
export const DELETE = api<Params<{ id: string }>>(async (req, ctx) => {
  const ownerId = await accountOwnerOrThrow();
  await requireKeyManagementOrigin(req);
  return revokeApiKey(ownerId, (await ctx.params).id);
});
