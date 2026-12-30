import { actorOrThrow, requireCapability } from "@/modules/identity/server";
import { saveTermComment } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/** Dönem karnesi: çoklu görüş kaydı (yönetici, etüt mesulü veya kendi dersinin öğretmeni). */
export const PUT = api(async (req) => {
  const actor = await actorOrThrow();
  await requireCapability(actor.ownerId, "parentReports");
  return saveTermComment(actor, await req.json());
});
