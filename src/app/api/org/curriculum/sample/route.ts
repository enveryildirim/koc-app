import { api } from "@/shared/http";
import { accountOwnerOrThrow } from "@/modules/identity/server";
import { addSampleCurriculum } from "@/modules/school-administration/server";

export const POST = api(async () => addSampleCurriculum(await accountOwnerOrThrow()));
