import { mcpAddress } from "@/mcp/endpoint";
import { exchangeMcpToken } from "@/modules/identity/server";
import { oauthBody, oauthRateLimit, oauthResponse } from "../request";

export async function POST(req: Request) {
  const limited = oauthRateLimit(req, "token", 120);
  if (limited) return limited;
  const body = await oauthBody(req, "application/x-www-form-urlencoded");
  if (!body) return oauthResponse({ error: "invalid_request" }, 400);
  const params = new URLSearchParams(body);
  if (new Set(params.keys()).size !== params.size) return oauthResponse({ error: "invalid_request" }, 400);
  const { resource } = await mcpAddress();
  const authorization = req.headers.get("authorization");
  const result = await exchangeMcpToken(params, authorization, resource);
  if (!result.error) return oauthResponse(result);
  if (result.error === "invalid_client" && authorization) {
    return oauthResponse(result, 401, { "WWW-Authenticate": 'Basic realm="ders-takip"' });
  }
  return oauthResponse(result, 400);
}
