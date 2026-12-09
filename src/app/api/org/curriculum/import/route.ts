import { api } from "@/shared/http";
import { accountOwnerOrThrow } from "@/modules/identity/server";
import { uploadCurriculum } from "@/modules/school-administration/server";

export const POST = api(async (req) => uploadCurriculum(await accountOwnerOrThrow(), await req.json()));
