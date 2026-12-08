import { api, created } from "@/shared/http";
import { accountOwnerOrThrow } from "@/modules/identity/server";
import { createAcademicYear } from "@/modules/enrollment/server";

export const POST = api(async (req) => {
  const year = await createAcademicYear(await accountOwnerOrThrow(), await req.json());
  return created({ id: year.id });
});
