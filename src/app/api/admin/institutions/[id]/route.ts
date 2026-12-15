import { api, type Params } from "@/shared/http";
import { renameInstitution, setPeriodExamPreparation } from "@/modules/identity/server";

export const PATCH = api<Params<{ id: string }>>(async (req, ctx) => {
  const { id } = await ctx.params;
  const input = await req.json();
  return input?.periodExamPreparation !== undefined ? setPeriodExamPreparation(id, input) : renameInstitution(id, input);
});
