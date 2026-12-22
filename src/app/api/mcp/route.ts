import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { readRequestBody } from "@modelcontextprotocol/sdk/server/requestBody.js";
import { MCP_SCOPE, ownerFromMcpToken } from "@/modules/identity/server";
import { createBankServer } from "@/mcp/bank-server";
import { acceptsMcpOrigin, mcpAddress, MCP_RESOURCE_METADATA, mcpUnavailable } from "@/mcp/endpoint";
import { clientIp, hit } from "@/shared/rateLimit";
import { MCP_ID } from "@/shared/mcp";
import { hasLongText, MAX_TOOL_TEXT } from "@/mcp/limits";

/**
 * Uzaktan MCP (Streamable HTTP, durumsuz): soru havuzu araçları (src/mcp/bank-server.ts).
 * Kimlik: OAuth erişim belirteci; belirtecin izni tek birime ve izin ekranında seçilen kapsama (okuma/yazma, dersler,
 * düzeyler) bağlıdır; kapsam her araç çağrısında uygulanır.
 * Her istek için yeni sunucu + transport (oturum tutulmaz). Görsel yalnızca base64 kabul edilir.
 */
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 8 * 1024 * 1024; // One 5 MiB image after base64 encoding, plus question text.
const NO_STORE = { "Cache-Control": "no-store" };
const inFlight = new Map<string, number>();
let totalInFlight = 0;

function requestError(status: number, code: number, message: string) {
  return Response.json({ jsonrpc: "2.0", error: { code, message }, id: null }, { status, headers: NO_STORE });
}

const unauthorized = (issuer: string, invalid: boolean) =>
  Response.json(
    { jsonrpc: "2.0", error: { code: -32001, message: "Geçerli bağlantı izni gerekli." }, id: null },
    { status: 401, headers: { ...NO_STORE, "WWW-Authenticate": `Bearer realm="${MCP_ID}", resource_metadata="${issuer}${MCP_RESOURCE_METADATA}", scope="${MCP_SCOPE}"${invalid ? ', error="invalid_token"' : ""}` } },
  );

const tooMany = (retryAfter: number) =>
  Response.json(
    { jsonrpc: "2.0", error: { code: -32029, message: `Çok fazla istek. ${retryAfter} saniye sonra tekrar deneyin.` }, id: null },
    { status: 429, headers: { ...NO_STORE, "Retry-After": String(retryAfter) } },
  );

/** İstek sınırı: adres başına dakikada 300 istek; geçersiz belirteçle 10 dakikada 20 deneme (tahmine karşı). */
async function handle(req: Request) {
  const ip = clientIp(req);
  const rate = hit(`mcp:${ip}`, 300, 60_000);
  if (!rate.ok) return tooMany(rate.retryAfter);
  const endpoint = await mcpAddress();
  if (!endpoint) return mcpUnavailable();
  const { issuer, resource } = endpoint;
  if (!acceptsMcpOrigin(req, issuer)) return requestError(403, -32000, "İstek kaynağına izin verilmiyor.");
  const auth = req.headers.get("authorization") ?? "";
  const token = /^Bearer\s+(.+)$/i.exec(auth)?.[1]?.trim() ?? "";
  const owner = await ownerFromMcpToken(token, resource);
  if (!owner) {
    if (!auth) return unauthorized(issuer, false); // OAuth keşfi için ilk istek kimlik bilgisi içermez.
    const bad = hit(`mcp:bad:${ip}`, 20, 10 * 60_000);
    return bad.ok ? unauthorized(issuer, true) : tooMany(bad.retryAfter);
  }
  const ownerInFlight = inFlight.get(owner.id) ?? 0;
  if (totalInFlight >= 8 || ownerInFlight >= 2) return tooMany(1);
  totalInFlight++;
  inFlight.set(owner.id, ownerInFlight + 1);
  try {
    let parsedBody: unknown;
    if (req.method === "POST") {
      try {
        const body = await readRequestBody(req, MAX_BODY_BYTES);
        if (body.tooLarge) return requestError(413, -32000, "İstek 8 MiB sınırını aşıyor. Soruları daha küçük gruplara ayırın.");
        parsedBody = JSON.parse(body.text);
      } catch {
        return requestError(400, -32700, "Geçersiz JSON gövdesi.");
      }
      if (Array.isArray(parsedBody)) return requestError(400, -32600, "Her HTTP isteğinde bir MCP mesajı gönderin.");
      if (hasLongText(parsedBody)) return requestError(413, -32000, `Bir metin alanı ${MAX_TOOL_TEXT} karakter sınırını aşıyor.`);
    }
    const server = await createBankServer({ ownerId: async () => owner.id, appUrl: issuer, localFiles: false, scope: owner.scope, by: owner.by });
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined, enableJsonResponse: true, maxRequestBodySize: MAX_BODY_BYTES,
    });
    try {
      await server.connect(transport);
      const response = await transport.handleRequest(req, { parsedBody });
      response.headers.set("Cache-Control", "no-store");
      return response;
    } finally {
      await server.close();
    }
  } finally {
    totalInFlight--;
    const remaining = (inFlight.get(owner.id) ?? 1) - 1;
    if (remaining) inFlight.set(owner.id, remaining);
    else inFlight.delete(owner.id);
  }
}

function methodNotAllowed() {
  return Response.json(
    { jsonrpc: "2.0", error: { code: -32000, message: "Yönteme izin verilmiyor." }, id: null },
    { status: 405, headers: { ...NO_STORE, Allow: "POST" } },
  );
}

export const POST = handle;
export const GET = methodNotAllowed;
export const DELETE = methodNotAllowed;
