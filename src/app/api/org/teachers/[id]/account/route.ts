import { api, created, type Params } from "@/shared/http";
import { notFound } from "@/shared/errors";
import { accountOwnerOrThrow, openMentorAccount, removeMentorAccount } from "@/modules/identity/server";
import { findTeacher } from "@/modules/schedule/server";

/** Etüt mesulüne hesap açar (yalnız kurum yöneticisi). Gövde: { email }. Dönen: { token } (davet; şifresi olan hesapta null) */
export const POST = api<Params<{ id: string }>>(async (req, ctx) => {
  const ownerId = await accountOwnerOrThrow();
  const t = await findTeacher(ownerId, (await ctx.params).id);
  if (!t || t.archivedAt) throw notFound();
  return created(await openMentorAccount(ownerId, t, await req.json().catch(() => ({}))));
});

/** Mesul hesabını bu kurumdan kaldırır; oturumu kapanır. */
export const DELETE = api<Params<{ id: string }>>(async (_req, ctx) => {
  const ownerId = await accountOwnerOrThrow();
  const t = await findTeacher(ownerId, (await ctx.params).id);
  if (!t) throw notFound();
  await removeMentorAccount(ownerId, t.id);
});
