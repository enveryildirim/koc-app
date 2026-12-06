import { api, type Params } from "@/shared/http";
import { accountOwnerOrThrow, revokeApiKey } from "@/modules/identity/server";

/** Anahtarı iptal et (silinmez; listede "iptal edildi" görünür). */
export const DELETE = api<Params<{ id: string }>>(async (_req, ctx) => revokeApiKey(await accountOwnerOrThrow(), (await ctx.params).id));
