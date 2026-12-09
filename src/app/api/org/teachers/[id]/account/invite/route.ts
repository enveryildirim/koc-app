import { api, type Params } from "@/shared/http";
import { notFound } from "@/shared/errors";
import { accountOwnerOrThrow, renewMentorInvite } from "@/modules/identity/server";
import { findTeacher } from "@/modules/schedule/server";

/** Davet bağlantısını yeniler (şifre unutulduğunda da). Eski bağlantı çalışmaz olur. Dönen: { token } */
export const POST = api<Params<{ id: string }>>(async (_req, ctx) => {
  const ownerId = await accountOwnerOrThrow();
  const t = await findTeacher(ownerId, (await ctx.params).id);
  if (!t) throw notFound();
  return renewMentorInvite(ownerId, t.id);
});
