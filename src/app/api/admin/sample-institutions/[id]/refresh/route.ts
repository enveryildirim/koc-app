import { api, type Params } from "@/shared/http";
import { refreshSampleInstitution } from "@/modules/sample/server";

/** Örnek kurumu bugüne getirir: son getirmeden bu yana yoklamalar ve ödevler. */
export const maxDuration = 300;
export const POST = api<Params<{ id: string }>>(async (_req, ctx) => refreshSampleInstitution((await ctx.params).id));
