/**
 * Bugsink / Sentry uyumlu ortak hata izleme yardımcıları (istemci + sunucu güvenli).
 */

export type ParsedDsn = {
  dsn: string;
  publicKey: string;
  projectId: string;
  envelopeUrl: string;
};

const TOKEN_PATH_RE = /\/(o|veli|cozum|davet|sifre)\/[^/?#]+/gi;

export const PRIVACY_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [] as never[],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  hostName: false,
  stackFrameVariables: false,
  frameContextLines: 5,
};

/** Sentry / Bugsink DSN adresini ayrıştırır; boş ya da geçersizse null döner. */
export function parseDsn(raw: string | undefined): ParsedDsn | null {
  const dsn = raw?.trim();
  if (!dsn) return null;
  let url: URL;
  try {
    url = new URL(dsn);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const publicKey = url.username;
  if (!publicKey) return null;
  const segments = url.pathname.split("/").filter(Boolean);
  const projectId = segments.pop();
  if (!projectId) return null;
  const prefix = segments.length ? `/${segments.join("/")}` : "";
  return {
    dsn,
    publicKey,
    projectId,
    envelopeUrl: `${url.origin}${prefix}/api/${projectId}/envelope/`,
  };
}

/**
 * Tarayıcı tarafı için iç ağ adresini gizleyen sahte host'lu DSN üretir.
 * İstemci zaten same-origin `/api/error-report` tünelini kullandığı için gerçek adres sunucuda kalır.
 */
export function toClientDsn(raw: string | undefined): string | null {
  const parsed = parseDsn(raw);
  if (!parsed) return null;
  return `https://${parsed.publicKey}@bugsink.local/${parsed.projectId}`;
}

/** Sorgu parametrelerini, hash'i ve tekil bağlantı anahtarlarını (token) URL'den temizler. */
export function scrubUrl(value: string): string {
  const withoutQuery = value.split(/[?#]/, 1)[0] ?? "";
  return withoutQuery.replace(TOKEN_PATH_RE, "/$1/[redacted]");
}

/** Next.js yönlendirme / 404 denetim akışı hatalarını gerçek hatalardan ayırır. */
export function isNextNavigationError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const digest = (err as { digest?: unknown }).digest;
  if (typeof digest !== "string") return false;
  return (
    digest.startsWith("NEXT_REDIRECT") ||
    digest.startsWith("NEXT_NOT_FOUND") ||
    digest.startsWith("NEXT_HTTP_ERROR_FALLBACK")
  );
}

/** Sentry envelope ilk satırındaki `dsn` alanını sunucudaki gerçek DSN ile değiştirir. */
export function rewriteEnvelopeDsn(rawBody: Uint8Array, realDsn: string): Uint8Array | null {
  const newlineIdx = rawBody.indexOf(0x0a); // '\n'
  const headerBytes = newlineIdx === -1 ? rawBody : rawBody.subarray(0, newlineIdx);
  const restBytes = newlineIdx === -1 ? new Uint8Array(0) : rawBody.subarray(newlineIdx);
  let header: unknown;
  try {
    header = JSON.parse(new TextDecoder().decode(headerBytes));
  } catch {
    return null;
  }
  if (!header || typeof header !== "object" || Array.isArray(header)) return null;
  const nextHeader = new TextEncoder().encode(JSON.stringify({ ...header, dsn: realDsn }));
  const out = new Uint8Array(nextHeader.length + restBytes.length);
  out.set(nextHeader, 0);
  out.set(restBytes, nextHeader.length);
  return out;
}
