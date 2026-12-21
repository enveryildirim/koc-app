import { importAolLogins } from "@/modules/enrollment/server";
import { accountOwnerOrThrow, requireCapability } from "@/modules/identity/server";
import { api, readForm } from "@/shared/http";

/** Toplu AÖL bilgisi (file ya da text): Öğrenci No (kurum), Okul No (AÖL), şifre. Şifre şifreli saklanır. */
export const POST = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "aolSync");
  return importAolLogins(ownerId, await readForm(req, 3));
});
