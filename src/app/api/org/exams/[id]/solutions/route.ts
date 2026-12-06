import { api, type Params } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { setSolutionsOpen } from "@/modules/exams/server";

/** Çözümleri yayınla / kapat: { open: boolean }. */
export const PUT = api<Params<{ id: string }>>(async (req, ctx) => {
  const ownerId = await ownerOrThrow();
  await setSolutionsOpen(ownerId, (await ctx.params).id, await req.json());
});
