import { api, created } from "@/shared/http";
import { accountOwnerOrThrow } from "@/modules/identity/server";
import { createLevel } from "@/modules/catalog/server";

/** Listeye düzey. Gövde: { name, code? } */
export const POST = api(async (req) => {
  const l = await createLevel(await accountOwnerOrThrow(), await req.json());
  return created({ id: l.id });
});
