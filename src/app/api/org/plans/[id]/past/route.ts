import { api, type Params } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { markPastTopicsDone, undoTopicsDone } from "@/modules/planning/server";
import { ymd } from "@/shared/date";

/** Son haftası geçmiş, işaretlenmemiş konuları işlendi sayar; dönen `ids` geri almak içindir. */
export const POST = api<Params<{ id: string }>>(async (_req, ctx) => {
  return markPastTopicsDone(await ownerOrThrow(), (await ctx.params).id, ymd());
});

/** Toplu işaretlemeyi geri alır: `{ ids }`. */
export const DELETE = api<Params<{ id: string }>>(async (req, ctx) => {
  await undoTopicsDone(await ownerOrThrow(), (await ctx.params).id, await req.json());
});
