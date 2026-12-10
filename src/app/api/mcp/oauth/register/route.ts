import { registerMcpClient } from "@/modules/identity/server";
import { oauthBody, oauthRateLimit, oauthResponse } from "../request";

export async function POST(req: Request) {
  const limited = oauthRateLimit(req, "register", 60, 60 * 60_000);
  if (limited) return limited;
  const body = await oauthBody(req, "application/json");
  let input: unknown;
  try {
    input = JSON.parse(body ?? "");
  } catch {
    return oauthResponse({ error: "invalid_client_metadata" }, 400);
  }
  const client = await registerMcpClient(input);
  return client ? oauthResponse(client, 201) : oauthResponse({ error: "invalid_client_metadata" }, 400);
}
