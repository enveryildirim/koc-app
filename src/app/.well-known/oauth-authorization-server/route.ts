import { mcpAddress, mcpUnavailable } from "@/mcp/endpoint";
import { MCP_SCOPE, OAUTH_METHODS } from "@/modules/identity/server";
import { MCP_CONSENT_PATH } from "@/shared/mcp";

export async function GET() {
  const endpoint = await mcpAddress();
  if (!endpoint) return mcpUnavailable();
  const { issuer } = endpoint;
  return Response.json({
    issuer,
    authorization_endpoint: issuer + MCP_CONSENT_PATH,
    token_endpoint: issuer + "/api/mcp/oauth/token",
    registration_endpoint: issuer + "/api/mcp/oauth/register",
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: OAUTH_METHODS,
    scopes_supported: [MCP_SCOPE],
    authorization_response_iss_parameter_supported: true,
  });
}
