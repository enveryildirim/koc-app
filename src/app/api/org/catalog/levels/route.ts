import { api, created } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { createLevel } from "@/modules/catalog/server";

/** Listeye düzey. Gövde: { name, code? } */
export const POST = api(async (req) => {
  const l = await createLevel(await ownerOrThrow(), await req.json());
  return created({ id: l.id });
});
