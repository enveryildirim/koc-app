import { clientIp, hit } from "@/shared/rateLimit";
import { readRequestBody } from "@modelcontextprotocol/sdk/server/requestBody.js";

export function oauthResponse(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(data, { status, headers: { ...headers, "Cache-Control": "no-store", Pragma: "no-cache" } });
}

export function oauthRateLimit(req: Request, route: string, limit: number, windowMs = 60_000) {
  const rate = hit(`mcp-oauth:${route}:${clientIp(req)}`, limit, windowMs);
  if (!rate.ok) return oauthResponse({ error: "temporarily_unavailable" }, 429, { "Retry-After": String(rate.retryAfter) });
}

export async function oauthBody(req: Request, type: string) {
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== type) return null;
  try {
    const body = await readRequestBody(req, 16_384);
    return body.tooLarge ? null : body.text;
  } catch {
    return null;
  }
}
