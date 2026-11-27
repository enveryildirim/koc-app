import { createAccount } from "@/modules/identity/server";
import { api } from "@/shared/http";

export const POST = api(async (req) => createAccount(await req.json().catch(() => null)));
