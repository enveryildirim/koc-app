import { api, type Params } from "@/shared/http";
import { changeMembership } from "@/modules/identity/server";

export const POST = api<Params<{ id: string }>>(async (req, ctx) =>
  changeMembership((await ctx.params).id, await req.json()));
