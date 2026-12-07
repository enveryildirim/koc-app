import { api, created } from "@/shared/http";
import { accountOwnerOrThrow, createApiKey } from "@/modules/identity/server";

/** Yeni API anahtarı: { name } → { id, key } (anahtar yalnızca bu yanıtta görünür). */
export const POST = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  const body = await req.json().catch(() => ({}));
  return created(await createApiKey(ownerId, body));
});
