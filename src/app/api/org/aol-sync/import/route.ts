import { importAolSync } from "@/modules/enrollment/server";
import { accountOwnerOrThrow, requireCapability } from "@/modules/identity/server";
import { api } from "@/shared/http";

/** Onaysız çağrı önizler, `approval` ile çağrı dönem derslerini ve puanları kaydeder. */
export const POST = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "aolSync");
  return importAolSync(ownerId, await req.json());
});
