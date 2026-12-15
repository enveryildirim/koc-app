import { api, type Params } from "@/shared/http";
import { updateInstitution } from "@/modules/identity/server";

/** Birimin adı, kurumu, türü ve yetenek ayarı: { name?, groupId?, type?, features? } */
export const PATCH = api<Params<{ id: string }>>(async (req, ctx) => updateInstitution((await ctx.params).id, await req.json()));
