import { accountOwnerOrThrow } from "@/modules/identity/server";
import { setSetupStepSkipped } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/** Özet'teki kurulum rehberinde bir adımı atlar ya da geri alır. body: { key, skipped }. */
export const PUT = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  return setSetupStepSkipped(ownerId, await req.json());
});
