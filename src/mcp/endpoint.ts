import "server-only";
import { publicOrigin } from "@/shared/origin";

export const MCP_RESOURCE_METADATA = "/.well-known/oauth-protected-resource/api/mcp";

export async function mcpAddress() {
  const issuer = new URL(process.env.MCP_APP_URL || await publicOrigin()).origin;
  return { issuer, resource: `${issuer}/api/mcp` };
}
