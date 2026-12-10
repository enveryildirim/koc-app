import "server-only";
import { headers } from "next/headers";

export const MCP_RESOURCE_METADATA = "/.well-known/oauth-protected-resource/api/mcp";

export async function mcpAddress() {
  const production = process.env.NODE_ENV === "production";
  const configured = process.env.MCP_APP_URL || process.env.APP_URL;
  if (production && !configured) return null;

  try {
    const url = new URL(configured || `http://${(await headers()).get("host") ?? "localhost:3000"}`);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    if (url.protocol !== "https:" && (production || !loopback || url.protocol !== "http:")) return null;
    return { issuer: url.origin, resource: `${url.origin}/api/mcp` };
  } catch {
    return null;
  }
}

export const mcpUnavailable = () => Response.json(
  { error: "MCP için geçerli bir HTTPS adresi yapılandırın." },
  { status: 503, headers: { "Cache-Control": "no-store" } },
);

export function acceptsMcpOrigin(req: Request, issuer: string) {
  const origin = req.headers.get("origin");
  return origin === null || origin === issuer;
}
