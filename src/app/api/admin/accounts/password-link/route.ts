import { issuePasswordLink } from "@/modules/identity/server";
import { api, created } from "@/shared/http";

/** Var olan hesaba tek kullanımlık şifre bağlantısı (platform yöneticisi). Gövde: { email }. Dönen: { token } */
export const POST = api(async (req) => created(await issuePasswordLink(await req.json().catch(() => null))));
