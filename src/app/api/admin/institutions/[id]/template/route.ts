import { api, type Params } from "@/shared/http";
import { importTemplate } from "@/modules/transfer/server";

/** Hazır şablonu birime ekleme: { template, apply } (apply true uygular, yoksa önizleme). */
export const POST = api<Params<{ id: string }>>(async (req, ctx) => importTemplate((await ctx.params).id, await req.json()));
