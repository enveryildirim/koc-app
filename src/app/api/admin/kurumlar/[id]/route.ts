import { api, type Params } from "@/shared/http";
import { renameInstitution } from "@/modules/identity/server";

export const PATCH = api<Params<{ id: string }>>(async (req, ctx) =>
  renameInstitution((await ctx.params).id, (await req.json())?.name));
