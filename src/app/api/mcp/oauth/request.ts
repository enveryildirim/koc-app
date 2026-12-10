import { clientIp, hit } from "@/shared/rateLimit";

export function oauthResponse(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(data, { status, headers: { ...headers, "Cache-Control": "no-store", Pragma: "no-cache" } });
}

export function oauthRateLimit(req: Request, route: string, limit: number, windowMs = 60_000) {
  const rate = hit(`mcp-oauth:${route}:${clientIp(req)}`, limit, windowMs);
  if (!rate.ok) return oauthResponse({ error: "temporarily_unavailable" }, 429, { "Retry-After": String(rate.retryAfter) });
}

export async function oauthBody(req: Request, type: string) {
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== type) return null;
  const reader = req.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let size = 0;
  let value = "";
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) return value + decoder.decode();
    size += chunk.value.byteLength;
    if (size > 16_384) {
      void reader.cancel();
      return null;
    }
    value += decoder.decode(chunk.value, { stream: true });
  }
}
