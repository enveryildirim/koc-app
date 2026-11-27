import { api } from "@/shared/http";
import { createInstitution } from "@/modules/identity/server";

export const POST = api(async (req) => createInstitution((await req.json()).name));
