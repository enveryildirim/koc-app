import { api, created, type Params } from "@/shared/http";
import { addInstitutionToGroup } from "@/modules/identity/server";

/** Kuruma yeni birim: { name, type }. Kurumun yöneticileri yeni birime de eklenir. */
export const POST = api<Params<{ id: string }>>(async (req, ctx) => created(await addInstitutionToGroup((await ctx.params).id, await req.json())));
