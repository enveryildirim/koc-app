import { api, type Params } from "@/shared/http";
import { notFound } from "@/shared/errors";
import { accountOwnerOrThrow, ownerOrThrow } from "@/modules/identity/server";
import { setMentorClasses } from "@/modules/enrollment/server";
import { deleteTeacher, findTeacher, updateTeacher } from "@/modules/schedule/server";

/** Ad, rol, branş. Rolü öğretmene dönen kişinin etüt mesulü olduğu sınıflar boşa çıkar. */
export const PUT = api<Params<{ id: string }>>(async (req, ctx) => {
  const ownerId = await ownerOrThrow();
  const { id } = await ctx.params;
  const body = await req.json();
  const current = await findTeacher(ownerId, id);
  if (!current) throw notFound();
  // Rol değişimi giriş bağlantısının yetkisini de değiştirir (öğretmen ↔ etüt mesulü): yalnızca kurum hesabı yapar
  if (body?.role !== undefined && body.role !== current.role) await accountOwnerOrThrow();
  await updateTeacher(ownerId, id, body);
  if ((await findTeacher(ownerId, id))?.role !== "MENTOR") await setMentorClasses(ownerId, id, []);
});

/** Ders oturumu olan öğretmen silinmez, arşivlenir. Dönen: { archived, sessions } */
export const DELETE = api<Params<{ id: string }>>(async (_req, ctx) => deleteTeacher(await ownerOrThrow(), (await ctx.params).id));
