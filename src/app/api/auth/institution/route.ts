import { api } from "@/shared/http";
import { switchInstitution } from "@/modules/identity/server";

export const POST = api(async (req) => {
  const body = await req.json();
  return switchInstitution(String(body.institutionId ?? ""));
});
