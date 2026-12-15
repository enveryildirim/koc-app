import { api, type Params } from "@/shared/http";
import { accountOwnerOrThrow } from "@/modules/identity/server";
import { saveAcademicTerms } from "@/modules/enrollment/server";

/** Yılın dönemlerini (devreleri) eşitler. body: { terms: [{ id?, name, startsOn, endsOn }] } */
export const PUT = api<Params<{ id: string }>>(async (req, ctx) => {
  const ownerId = await accountOwnerOrThrow();
  return { terms: await saveAcademicTerms(ownerId, (await ctx.params).id, await req.json()) };
});
