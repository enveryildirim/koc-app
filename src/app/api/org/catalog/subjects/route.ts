import { api, created } from "@/shared/http";
import { accountOwnerOrThrow } from "@/modules/identity/server";
import { createSubject } from "@/modules/catalog/server";

/** Kataloğa ders. Gövde: { name, code?, kind? } */
export const POST = api(async (req) => {
  const s = await createSubject(await accountOwnerOrThrow(), await req.json());
  return created({ id: s.id });
});
