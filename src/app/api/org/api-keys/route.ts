import { api, created } from "@/shared/http";
import { accountOwnerOrThrow, createApiKey } from "@/modules/identity/server";
import { invalid } from "@/shared/errors";
import { requireKeyManagementOrigin } from "./browser-origin";

/** Yeni API anahtarı: { name } → { id, key } (anahtar yalnızca bu yanıtta görünür). */
export const POST = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireKeyManagementOrigin(req);
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw invalid("Anahtar bilgileri JSON biçiminde gönderilmelidir.");
  }
  const response = created(await createApiKey(ownerId, await req.json()));
  response.headers.set("Cache-Control", "no-store");
  return response;
});
