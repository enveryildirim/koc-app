import { deleteAolLogin, setAolLogin } from "@/modules/enrollment/server";
import { accountOwnerOrThrow, requireCapability } from "@/modules/identity/server";
import { api, type Params } from "@/shared/http";

type Ctx = Params<{ studentId: string }>;

/** Öğrencinin AÖL bilgisini (`{ schoolNo, password }`) yazar; şifre şifreli saklanır. */
export const PUT = api<Ctx>(async (req, ctx) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "aolSync");
  return setAolLogin(ownerId, (await ctx.params).studentId, await req.json());
});

export const DELETE = api<Ctx>(async (_req, ctx) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "aolSync");
  await deleteAolLogin(ownerId, (await ctx.params).studentId);
});
