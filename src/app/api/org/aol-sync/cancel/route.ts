import { cancelAolSync } from "@/modules/enrollment/server";
import { accountOwnerOrThrow, requireCapability } from "@/modules/identity/server";
import { api } from "@/shared/http";

export const POST = api(async () => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "aolSync");
  return cancelAolSync(ownerId);
});
