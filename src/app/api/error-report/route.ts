import { crossSiteWrite } from "@/shared/cross-site";
import { parseDsn, rewriteEnvelopeDsn } from "@/shared/error-tracking";
import { clientIp, hit } from "@/shared/rateLimit";

const MAX_ENVELOPE_BYTES = 256 * 1024;

async function readBounded(req: Request, maxBytes: number): Promise<Uint8Array | "too_large" | null> {
  const length = Number(req.headers.get("content-length") ?? NaN);
  if (Number.isFinite(length) && length > maxBytes) return "too_large";
  const reader = req.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return "too_large";
    }
    chunks.push(value);
  }
  if (total === 0) return null;
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

export async function POST(req: Request) {
  if (crossSiteWrite(req)) {
    return new Response(null, { status: 403 });
  }
  const parsed = parseDsn(process.env.SENTRY_DSN);
  if (!parsed) {
    return new Response(null, { status: 204 });
  }
  const rl = hit(`error-report:${clientIp(req)}`, 30, 60_000);
  if (!rl.ok) {
    return new Response(null, { status: 429, headers: { "retry-after": String(rl.retryAfter) } });
  }
  const body = await readBounded(req, MAX_ENVELOPE_BYTES);
  if (body === "too_large") return new Response(null, { status: 413 });
  if (!body) return new Response(null, { status: 400 });

  const rewritten = rewriteEnvelopeDsn(body, parsed.dsn);
  if (!rewritten) return new Response(null, { status: 400 });

  try {
    await fetch(parsed.envelopeUrl, {
      method: "POST",
      headers: {
        "content-type": "application/x-sentry-envelope",
        "x-sentry-auth": `Sentry sentry_version=7, sentry_key=${parsed.publicKey}`,
      },
      body: Buffer.from(rewritten),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Bugsink erişilemiyorsa kullanıcı deneyimi etkilenmesin
  }
  return new Response(null, { status: 204 });
}
