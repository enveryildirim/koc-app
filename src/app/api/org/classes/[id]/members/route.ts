import { api, type Params } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { addClassMember } from "@/modules/enrollment/server";

/** Öğrenciyi sınıfa ek üye yapar. Gövde: { studentId } */
export const POST = api<Params<{ id: string }>>(async (req, ctx) => {
  const ownerId = await ownerOrThrow();
  const { id } = await ctx.params;
  await addClassMember(ownerId, id, await req.json());
});
