import { createAccount } from "@/modules/identity/server";
import { api, created } from "@/shared/http";

export const POST = api(async (req) => created(await createAccount(await req.json().catch(() => null))));
