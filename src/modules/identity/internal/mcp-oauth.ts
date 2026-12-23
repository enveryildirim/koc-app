import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { authSecret } from "../config";
import { prisma } from "@/shared/db";
import { z } from "@/shared/validation";

export const MCP_SCOPE = "question-bank";
export const OAUTH_METHODS = ["none", "client_secret_basic", "client_secret_post"] as const;
const ACCESS_SECONDS = 60 * 60;
const GRANT_MS = 90 * 24 * 60 * 60_000;
const CODE_MS = 5 * 60_000;
/** Bir hesabın bir birimdeki en çok bağlantısı; aşılınca en uzun süredir kullanılmayan kapanır. */
export const MAX_GRANTS = 20;
const REGISTRATION_MS = 24 * 60 * 60_000;
const hash = (value: string) => createHash("sha256").update(value).digest("base64url");
const randomToken = (prefix: string) => prefix + randomBytes(32).toString("base64url");
const pkceVerifier = /^[A-Za-z0-9._~-]{43,128}$/;
const ownerMembership = { role: "OWNER" };
const activeRegistration = (now: Date) => ({ OR: [{ registrationExpiresAt: null }, { registrationExpiresAt: { gt: now } }] });

/**
 * Bağlantının yetki kapsamı (izin ekranında seçilir, her araç çağrısında uygulanır):
 * - `access`: read = yalnız okuma; write = okuma + onaya soru gönderme ve eksik alan doldurma;
 * - `subjectIds` / `levelIds`: erişilen dersler ve düzeyler (katalog kimlikleri); null = hepsi.
 */
export type McpScope = { access: "read" | "write"; subjectIds: string[] | null; levelIds: string[] | null };

const idList = (v: string[] | null) => (v ? JSON.stringify([...new Set(v)].slice(0, 500)) : "");
function readIds(v: string) {
  if (!v) return null;
  try {
    const list = JSON.parse(v);
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return []; // Bozuk kayıt hiçbir şeye erişmez
  }
}
const scopeOf = (g: { access: string; subjectIds: string; levelIds: string }): McpScope => ({
  access: g.access === "read" ? "read" : "write", subjectIds: readIds(g.subjectIds), levelIds: readIds(g.levelIds),
});

function validRedirect(uri: string) {
  if (/[\\\s#]/.test(uri)) return false;
  try {
    const url = new URL(uri);
    if (url.username || url.password) return false;
    return url.protocol === "https:" ||
      (url.protocol === "http:" && ["127.0.0.1", "[::1]", "localhost"].includes(url.hostname));
  } catch {
    return false;
  }
}

const registration = z.object({
  client_name: z.string().trim().min(1).max(120).default("MCP istemcisi"),
  redirect_uris: z.array(z.string().max(2048).refine(validRedirect)).min(1).max(8),
  token_endpoint_auth_method: z.enum(OAUTH_METHODS).default("client_secret_basic"),
  grant_types: z.array(z.enum(["authorization_code", "refresh_token"])).default(["authorization_code"]),
  response_types: z.array(z.literal("code")).default(["code"]),
});

export async function registerMcpClient(input: unknown) {
  const parsed = registration.safeParse(input);
  if (!parsed.success || !parsed.data.grant_types.includes("authorization_code") || !parsed.data.response_types.includes("code")) return null;
  const { client_name, redirect_uris, token_endpoint_auth_method } = parsed.data;
  const secret = token_endpoint_auth_method === "none" ? null : randomToken("dt_client_");
  const now = new Date();
  await prisma.mcpOAuthClient.deleteMany({ where: { registrationExpiresAt: { lte: now } } });
  const client = await prisma.mcpOAuthClient.create({
    data: {
      name: client_name, redirectUris: JSON.stringify(redirect_uris), authMethod: token_endpoint_auth_method,
      secretHash: secret && hash(secret), registrationExpiresAt: new Date(now.getTime() + REGISTRATION_MS),
    },
  });
  return {
    client_id: client.id,
    ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
    client_name,
    redirect_uris,
    token_endpoint_auth_method,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
  };
}

export async function readMcpAuthorization(params: URLSearchParams, resource: string) {
  const clientId = params.get("client_id");
  const redirectUri = params.get("redirect_uri");
  const challenge = params.get("code_challenge");
  const state = params.get("state");
  if (!clientId || !redirectUri || !challenge || !/^[\w-]{43}$/.test(challenge) || (state && state.length > 1024) ||
    params.get("response_type") !== "code" || params.get("code_challenge_method") !== "S256" ||
    !matchesResource(params, resource) || (params.has("scope") && params.get("scope") !== MCP_SCOPE)) return null;
  const client = await prisma.mcpOAuthClient.findUnique({
    where: { id: clientId, ...activeRegistration(new Date()) }, select: { name: true, redirectUris: true },
  });
  if (!client || !(JSON.parse(client.redirectUris) as string[]).includes(redirectUri)) return null;
  return { clientId, clientName: client.name, redirectUri, challenge, state, resource };
}

type Authorization = NonNullable<Awaited<ReturnType<typeof readMcpAuthorization>>>;

/**
 * İzni verir ve tek kullanımlık kodu döndürür. Kapsamdaki ders / düzey kimliklerinin birime ait olduğunu çağıran denetler (izin ekranı).
 * `account.version`: izni veren oturumun doğrulanan sürümü. O sırada "Tüm cihazlardan çık" dendiyse izin verilmez (null).
 */
export async function approveMcpAuthorization(auth: Authorization, account: { id: string; version: number }, ownerId: string, scope: McpScope) {
  const userId = account.id;
  const now = new Date();
  const code = randomToken("dt_code_");
  return prisma.$transaction(async (tx) => {
    // Değeri değiştirmeyen yazma: sürümü denetler ve yazma kilidini alır. Oturum kapatma ya bundan önce biter (izin verilmez)
    // ya da izin yazıldıktan sonra çalışır ve onu siler (session.ts > closeAccountAccess)
    const current = await tx.user.updateMany({ where: { id: userId, sessionVersion: account.version }, data: { sessionVersion: account.version } });
    if (!current.count) return null;
    const membership = await tx.institutionMembership.findUnique({
      where: { userId_institutionId: { userId, institutionId: ownerId }, ...ownerMembership }, select: { userId: true },
    });
    if (!membership) return null;
    const client = await tx.mcpOAuthClient.updateMany({
      where: { id: auth.clientId, ...activeRegistration(now) }, data: { registrationExpiresAt: null },
    });
    if (!client.count) return null;
    await tx.mcpOAuthGrant.deleteMany({ where: { expiresAt: { lte: now } } });
    await tx.mcpOAuthGrant.create({
      data: {
        clientId: auth.clientId, resource: auth.resource, redirectUri: auth.redirectUri, challenge: auth.challenge,
        userId, ownerId, codeHash: hash(code), expiresAt: new Date(now.getTime() + CODE_MS),
        access: scope.access === "read" ? "read" : "write", subjectIds: idList(scope.subjectIds), levelIds: idList(scope.levelIds),
      },
    });
    return code;
  });
}

function matchesResource(params: URLSearchParams, resource: string) {
  const values = params.getAll("resource");
  return values.length === 0 || (values.length === 1 && values[0] === resource);
}

function clientCredentials(params: URLSearchParams, authorization: string | null) {
  if (!authorization) {
    const id = params.get("client_id");
    const secret = params.get("client_secret");
    return { id, secret, method: secret === null ? "none" : "client_secret_post" };
  }
  const match = /^Basic ([A-Za-z0-9+/]+=*)$/i.exec(authorization);
  if (!match || params.has("client_secret")) return null;
  const decoded = Buffer.from(match[1], "base64").toString("utf8");
  const split = decoded.indexOf(":");
  if (split < 0) return null;
  try {
    const decode = (value: string) => decodeURIComponent(value.replace(/\+/g, " "));
    const id = decode(decoded.slice(0, split));
    if (params.has("client_id") && params.get("client_id") !== id) return null;
    return { id, secret: decode(decoded.slice(split + 1)), method: "client_secret_basic" };
  } catch {
    return null;
  }
}

function sameHash(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function refreshToken(id: string, version: number, clientId: string) {
  const value = `dt_refresh_${id}.${version}`;
  const signature = createHmac("sha256", authSecret()).update("mcp-refresh:").update(clientId).update(":").update(value).digest("base64url");
  return `${value}.${signature}`;
}

/** Kullanılmış bir kod yeniden sunuldu: kod ele geçmiş olabilir, o kodla açılan bağlantı kapatılır (RFC 6749 4.1.2). */
async function revokeReplayedCode(clientId: string, code: string) {
  await prisma.mcpOAuthGrant.deleteMany({ where: { clientId, usedCodeHash: hash(code) } });
}

/** Yeni bağlantı kurulunca: aynı istemcinin bu birimdeki eski bağlantısı yenisiyle değişir, toplam sayı sınırlanır. */
async function retireOldGrants(tx: Prisma.TransactionClient, grant: { id: string; clientId: string; userId: string; ownerId: string }) {
  const { userId, ownerId, clientId } = grant;
  const others = { userId, ownerId, codeHash: null, id: { not: grant.id } };
  await tx.mcpOAuthGrant.deleteMany({ where: { ...others, clientId } });
  const rest = await tx.mcpOAuthGrant.findMany({ where: others, select: { id: true, createdAt: true, lastUsedAt: true } });
  const used = (g: (typeof rest)[number]) => (g.lastUsedAt ?? g.createdAt).getTime();
  const extra = rest.sort((a, b) => used(b) - used(a)).slice(MAX_GRANTS - 1);
  if (extra.length) await tx.mcpOAuthGrant.deleteMany({ where: { id: { in: extra.map((g) => g.id) } } });
}

export async function exchangeMcpToken(params: URLSearchParams, authorization: string | null, resource: string) {
  const credentials = clientCredentials(params, authorization);
  const client = credentials?.id ? await prisma.mcpOAuthClient.findUnique({ where: { id: credentials.id } }) : null;
  if (!credentials || !client || client.authMethod !== credentials.method ||
    (client.secretHash && !sameHash(hash(credentials.secret ?? ""), client.secretHash))) return { error: "invalid_client" } as const;
  if (!matchesResource(params, resource)) return { error: "invalid_target" } as const;
  if (params.has("scope") && params.get("scope") !== MCP_SCOPE) return { error: "invalid_scope" } as const;

  const now = new Date();
  const eligible = { clientId: client.id, resource, expiresAt: { gt: now }, membership: ownerMembership };
  const grantType = params.get("grant_type");
  let grant;
  if (grantType === "authorization_code") {
    const code = params.get("code");
    const verifier = params.get("code_verifier");
    const redirectUri = params.get("redirect_uri");
    if (!code || !verifier || !redirectUri || !pkceVerifier.test(verifier)) return { error: "invalid_grant" } as const;
    grant = await prisma.mcpOAuthGrant.findFirst({
      where: { ...eligible, codeHash: hash(code), redirectUri, challenge: hash(verifier) },
    });
    if (!grant) await revokeReplayedCode(client.id, code);
  } else if (grantType === "refresh_token") {
    const token = params.get("refresh_token");
    const match = /^dt_refresh_([a-z0-9]+)\.([1-9][0-9]{0,8})\.[\w-]{43}$/.exec(token ?? "");
    if (!match || !token || !sameHash(token, refreshToken(match[1], Number(match[2]), client.id))) return { error: "invalid_grant" } as const;
    grant = await prisma.mcpOAuthGrant.findFirst({ where: { ...eligible, id: match[1], codeHash: null } });
    const version = Number(match[2]);
    if (grant && version < grant.refreshVersion) {
      // Reuse of a rotated credential invalidates the connection, including its current access token.
      await prisma.mcpOAuthGrant.deleteMany({ where: { id: grant.id, refreshVersion: { gt: version } } });
    }
    if (grant?.refreshVersion !== version) return { error: "invalid_grant" } as const;
  } else {
    return { error: "unsupported_grant_type" } as const;
  }

  if (!grant) return { error: "invalid_grant" } as const;
  const accessToken = randomToken("dt_access_");
  const version = grant.refreshVersion + 1;
  const { id, codeHash, refreshVersion } = grant;
  const connecting = grantType === "authorization_code";
  const current = grant;
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.mcpOAuthGrant.updateMany({
      where: { ...eligible, id, codeHash, refreshVersion },
      data: {
        codeHash: null, accessHash: hash(accessToken), refreshVersion: version,
        accessExpiresAt: new Date(now.getTime() + ACCESS_SECONDS * 1000),
        expiresAt: connecting ? new Date(now.getTime() + GRANT_MS) : current.expiresAt,
        ...(connecting ? { usedCodeHash: codeHash } : {}),
      },
    });
    if (result.count && connecting) await retireOldGrants(tx, current);
    return result;
  });
  if (!updated.count) {
    // Aynı kod aynı anda iki kez sunuldu: kazananın bağlantısı da kapanır
    if (connecting) await revokeReplayedCode(client.id, params.get("code") ?? "");
    // Two exchanges may read the same version. The losing exchange must also revoke the winner's token.
    if (grantType === "refresh_token") await prisma.mcpOAuthGrant.deleteMany({
      where: { ...eligible, id: grant.id, refreshVersion: { gt: grant.refreshVersion } },
    });
    return { error: "invalid_grant" } as const;
  }
  return {
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: ACCESS_SECONDS,
    refresh_token: refreshToken(grant.id, version, client.id),
    scope: MCP_SCOPE,
  };
}

/**
 * Erişim belirtecinin bağlantısı: birim, kapsam ve değişikliklere yazılacak etiket (`by`: "onaylayan · istemci").
 * Geçersizse null.
 */
export async function ownerFromMcpToken(token: string, resource: string) {
  if (!/^dt_access_[\w-]{43}$/.test(token)) return null;
  const now = new Date();
  const grant = await prisma.mcpOAuthGrant.findFirst({
    where: { accessHash: hash(token), resource, accessExpiresAt: { gt: now }, expiresAt: { gt: now }, membership: ownerMembership },
    select: {
      id: true, lastUsedAt: true, access: true, subjectIds: true, levelIds: true, client: { select: { name: true } },
      membership: { select: { institution: { select: { id: true } }, user: { select: { name: true } } } },
    },
  });
  if (!grant) return null;
  if (!grant.lastUsedAt || now.getTime() - grant.lastUsedAt.getTime() > 60_000) {
    const touched = await prisma.mcpOAuthGrant.updateMany({
      where: { id: grant.id, accessHash: hash(token), membership: ownerMembership }, data: { lastUsedAt: now },
    });
    if (!touched.count) return null;
  }
  return {
    id: grant.membership.institution.id,
    scope: scopeOf(grant),
    by: `${grant.membership.user.name} · ${grant.client.name}`,
  };
}

export function listMcpGrants(ownerId: string) {
  return prisma.mcpOAuthGrant.findMany({
    where: { ownerId, codeHash: null, expiresAt: { gt: new Date() }, membership: ownerMembership },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, createdAt: true, lastUsedAt: true, client: { select: { name: true } }, redirectUri: true,
      access: true, subjectIds: true, levelIds: true, membership: { select: { user: { select: { name: true, email: true } } } },
    },
  }).then((list) => list.map(({ access, subjectIds, levelIds, membership, ...g }) => ({
    ...g, scope: scopeOf({ access, subjectIds, levelIds }), approvedBy: membership.user,
  })));
}

export function revokeMcpGrant(ownerId: string, id: string) {
  return prisma.mcpOAuthGrant.deleteMany({ where: { id, ownerId } });
}
