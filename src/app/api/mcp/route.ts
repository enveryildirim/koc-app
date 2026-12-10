import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { MCP_SCOPE, ownerFromApiKey, ownerFromMcpToken } from "@/modules/identity/server";
import { createBankServer } from "@/mcp/bank-server";
import { mcpAddress, MCP_RESOURCE_METADATA } from "@/mcp/endpoint";
import { clientIp, hit } from "@/shared/rateLimit";
import { MCP_ID } from "@/shared/mcp";

/**
 * Uzaktan MCP (Streamable HTTP, durumsuz): soru havuzu araçları (src/mcp/bank-server.ts).
 * Kimlik: OAuth erişim belirteci veya Yapay zekâ bağlantısı sayfasında oluşturulan kurum anahtarı.
 * Her istek için yeni sunucu + transport (oturum tutulmaz). Görsel yalnızca base64 kabul edilir.
 */
export const dynamic = "force-dynamic";

const unauthorized = (issuer: string, invalid: boolean) =>
  Response.json(
    { jsonrpc: "2.0", error: { code: -32001, message: "Geçerli bağlantı izni veya API anahtarı gerekli." }, id: null },
    { status: 401, headers: { "WWW-Authenticate": `Bearer realm="${MCP_ID}", resource_metadata="${issuer}${MCP_RESOURCE_METADATA}", scope="${MCP_SCOPE}"${invalid ? ', error="invalid_token"' : ""}` } },
  );

const tooMany = (retryAfter: number) =>
  Response.json(
    { jsonrpc: "2.0", error: { code: -32029, message: `Çok fazla istek. ${retryAfter} saniye sonra tekrar deneyin.` }, id: null },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );

/** İstek sınırı: adres başına dakikada 300 istek; geçersiz anahtarla 10 dakikada 20 deneme (anahtar tahminine karşı). */
async function handle(req: Request) {
  const ip = clientIp(req);
  const rate = hit(`mcp:${ip}`, 300, 60_000);
  if (!rate.ok) return tooMany(rate.retryAfter);
  const auth = req.headers.get("authorization") ?? "";
  const token = /^Bearer\s+(.+)$/i.exec(auth)?.[1]?.trim() ?? "";
  const { issuer, resource } = await mcpAddress();
  const owner = token.startsWith("dt_access_") ? await ownerFromMcpToken(token, resource) : await ownerFromApiKey(token);
  if (!owner) {
    if (!auth) return unauthorized(issuer, false); // OAuth keşfi için ilk istek kimlik bilgisi içermez.
    const bad = hit(`mcp:bad:${ip}`, 20, 10 * 60_000);
    return bad.ok ? unauthorized(issuer, true) : tooMany(bad.retryAfter);
  }
  const server = await createBankServer({
    // Anahtar her istekte yeniden çözülür; istek içinde kurum değişmez
    ownerId: async () => owner.id,
    appUrl: issuer,
    localFiles: false,
  });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    // Yanıt JSON olarak hazır (enableJsonResponse); sunucu istekten sonra kapanır
    void server.close();
  }
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
