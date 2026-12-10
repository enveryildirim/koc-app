import { acceptsMcpOrigin, mcpAddress, mcpUnavailable } from "@/mcp/endpoint";
import { registerMcpClient } from "@/modules/identity/server";
import { hit } from "@/shared/rateLimit";
import { oauthBody, oauthRateLimit, oauthResponse } from "../request";

export async function POST(req: Request) {
  const limited = oauthRateLimit(req, "register", 60, 60 * 60_000);
  if (limited) return limited;
  const endpoint = await mcpAddress();
  if (!endpoint) return mcpUnavailable();
  if (!acceptsMcpOrigin(req, endpoint.issuer)) return oauthResponse({ error: "invalid_request" }, 403);
  const body = await oauthBody(req, "application/json");
  let input: unknown;
  try {
    input = JSON.parse(body ?? "");
  } catch {
    return oauthResponse({ error: "invalid_client_metadata" }, 400);
  }
  // Persistent DCR records also need a deployment-wide ceiling independent of source addresses.
  const total = hit("mcp-oauth:register:global", 200, 60 * 60_000);
  if (!total.ok) return oauthResponse({ error: "temporarily_unavailable" }, 429, { "Retry-After": String(total.retryAfter) });
  const client = await registerMcpClient(input);
  return client ? oauthResponse(client, 201) : oauthResponse({ error: "invalid_client_metadata" }, 400);
}
