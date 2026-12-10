import { mcpAddress, mcpUnavailable } from "@/mcp/endpoint";
import { MCP_SCOPE } from "@/modules/identity/server";
import { MCP_NAME } from "@/shared/mcp";

export async function GET(_req: Request, { params }: { params: Promise<{ resource?: string[] }> }) {
  const path = (await params).resource?.join("/");
  if (path && path !== "api/mcp") return new Response(null, { status: 404 });
  const endpoint = await mcpAddress();
  if (!endpoint) return mcpUnavailable();
  const { issuer, resource } = endpoint;
  return Response.json({
    resource,
    resource_name: MCP_NAME,
    authorization_servers: [issuer],
    bearer_methods_supported: ["header"],
    scopes_supported: [MCP_SCOPE],
  });
}
