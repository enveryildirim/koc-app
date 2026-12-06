import { api, created } from "@/shared/http";
import { createInstitution } from "@/modules/identity/server";

export const POST = api(async (req) => created(await createInstitution((await req.json()).name)));
