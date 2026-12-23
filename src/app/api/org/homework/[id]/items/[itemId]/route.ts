import { api, type Params } from "@/shared/http";
import { actorOrThrow } from "@/modules/identity/server";
import { deleteHomeworkItem } from "@/modules/homework/server";

export const DELETE = api<Params<{ id: string; itemId: string }>>(async (_req, ctx) => {
  const a = await actorOrThrow();
  const { id, itemId } = await ctx.params;
  await deleteHomeworkItem(a.ownerId, id, itemId, { teacherId: a.role === "TEACHER" ? a.teacherId : undefined });
});
