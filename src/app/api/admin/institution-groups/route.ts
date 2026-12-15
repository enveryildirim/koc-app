import { api, created } from "@/shared/http";
import { createInstitutionGroup } from "@/modules/identity/server";

/** Yeni kurum (birimlerin çatısı): { name } */
export const POST = api(async (req) => created(await createInstitutionGroup(await req.json())));
