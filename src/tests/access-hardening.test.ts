import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/o/[token]/route";
import { PATCH } from "@/app/api/org/classes/[id]/route";
import {
  approveMcpAuthorization, changeMembership, createSession, exchangeMcpToken, issueAccessLink, ownerFromMcpToken,
  readMcpAuthorization, registerMcpClient,
} from "@/modules/identity/server";
import { publicOrigin } from "@/shared/origin";
import { prisma } from "@/shared/db";

/*
 * Güvenlik sağlamlaştırma, run-2 §6'dan kalanlar:
 * - Açık oturumun yerine başka bir giriş linki onaysız geçmez.
 * - Yapay zekâ bağlantısı: kod tekrarı bağlantıyı kapatır, yeniden bağlanınca eskisi değişir, sayı sınırlıdır, yöneticilikten
 *   çıkarılanın bağlantısı silinir.
 * - Sınıfın etüt mesulünü yalnız kurum yöneticisi değiştirir.
 * - Basılı bağlantıların kökü X-Forwarded-Host'tan alınmaz.
 */

const mocks = vi.hoisted(() => ({ directory: "", url: "", jar: new Map<string, string>(), headers: { host: "localhost:3000" } as Record<string, string> }));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (mocks.jar.has(k) ? { value: mocks.jar.get(k) } : undefined),
    set: (k: string, v: string) => { mocks.jar.set(k, v); },
    delete: (k: string) => { mocks.jar.delete(k); },
  }),
  headers: async () => new Headers(mocks.headers),
}));
vi.mock("@/shared/db", async () => {
  const { PrismaClient } = await import("@prisma/client");
  const { mkdtemp, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  mocks.directory = await mkdtemp(join(tmpdir(), "derstakip-hardening-"));
  const path = join(mocks.directory, "hardening.db");
  await writeFile(path, "");
  mocks.url = `file:${path}`;
  return { prisma: new PrismaClient({ datasourceUrl: mocks.url }) };
});

const ids = { unit: "", owner: "", admin: "", ali: "", mesul: "", mesulUser: "", room: "" };

beforeAll(async () => {
  const cli = createRequire(import.meta.url).resolve("prisma/build/index.js");
  const schema = fileURLToPath(new URL("../../prisma/schema.prisma", import.meta.url));
  await promisify(execFile)(process.execPath, [cli, "migrate", "deploy", "--schema", schema], {
    env: { ...process.env, DATABASE_URL: mocks.url, CHECKPOINT_DISABLE: "1" },
  });
  const group = await prisma.institutionGroup.create({ data: { name: "Örnek Kurum" } });
  ids.unit = (await prisma.institution.create({ data: { name: "Örnek Lise", type: "HIGH_SCHOOL", groupId: group.id } })).id;
  const user = (name: string, email: string) => prisma.user.create({ data: { name, email, passwordHash: "-" } }).then((u) => u.id);
  ids.owner = await user("Yönetici", "yonetici@example.test");
  ids.admin = await user("Platform", "platform@example.test");
  ids.mesulUser = await user("Hasan Mesul", "mesul@example.test");
  await prisma.platformAdmin.create({ data: { id: 1, userId: ids.admin } });
  const teacher = (name: string, role: string) => prisma.teacher.create({ data: { ownerId: ids.unit, name, branch: "", role } }).then((t) => t.id);
  ids.ali = await teacher("Ali Örnek", "TEACHER");
  ids.mesul = await teacher("Hasan Mesul", "MENTOR");
  await prisma.institutionMembership.create({ data: { userId: ids.owner, institutionId: ids.unit, role: "OWNER" } });
  await prisma.institutionMembership.create({ data: { userId: ids.mesulUser, institutionId: ids.unit, role: "MENTOR", teacherId: ids.mesul } });
  ids.room = (await prisma.classroom.create({ data: { ownerId: ids.unit, name: "9-A" } })).id;
});

afterAll(async () => {
  await prisma.$disconnect();
  await rm(mocks.directory, { recursive: true, force: true });
});

beforeEach(() => {
  mocks.jar.clear();
  mocks.headers = { host: "localhost:3000" };
});

const session = () => mocks.jar.get("sk_session");

describe("giriş linki", () => {
  const open = (token: string, method = "GET", headers: Record<string, string> = {}) => {
    const req = new Request(`http://localhost:3000/o/${token}`, { method, headers: { host: "localhost:3000", ...headers } });
    return (method === "GET" ? GET : POST)(req, { params: Promise.resolve({ token }) });
  };
  const linkOf = (id: string, name: string, role: string) => issueAccessLink(ids.unit, { id, name, role });

  it("oturum yokken doğrudan açılır; aynı link yeniden onay istemez", async () => {
    const token = await linkOf(ids.ali, "Ali Örnek", "TEACHER");
    expect((await open(token)).headers.get("location")).toBe("/ogretmen");
    expect(session()).toBeTruthy();
    expect((await open(token)).status).toBe(303);
  });

  it("başka bir linkin oturumu açıkken önce onay sorar", async () => {
    const mine = await linkOf(ids.ali, "Ali Örnek", "TEACHER");
    const other = await linkOf(ids.mesul, "Hasan <Mesul>", "MENTOR");
    await open(mine);
    const before = session();
    const asked = await open(other);
    expect(asked.status).toBe(200);
    const html = await asked.text();
    expect(html).toContain("Ali Örnek");
    expect(html).toContain("Örnek Lise");
    expect(html).not.toContain("<Mesul>");
    expect(session()).toBe(before);

    expect((await open(other, "POST", { origin: "null" })).status).toBe(403);
    expect(session()).toBe(before);
    expect((await open(other, "POST", { "sec-fetch-site": "same-origin" })).headers.get("location")).toBe("/kurum");
    expect(session()).not.toBe(before);
  });

  it("geçersiz link açık oturumu kapatmaz", async () => {
    await createSession(ids.owner, 0, ids.unit);
    const before = session();
    expect((await open("gecersiz-anahtar-123456")).headers.get("location")).toBe("/giris?link=gecersiz");
    expect(session()).toBe(before);
  });
});

describe("yapay zekâ bağlantıları", () => {
  const resource = "https://ders.example/api/mcp";
  const callback = "http://127.0.0.1:4000/callback";
  const register = async () => {
    const client = await registerMcpClient({ redirect_uris: [callback], token_endpoint_auth_method: "none" });
    if (!client) throw new Error("İstemci kaydedilemedi.");
    return client.client_id;
  };

  async function authorize(clientId: string) {
    const verifier = randomBytes(32).toString("base64url");
    const auth = await readMcpAuthorization(new URLSearchParams({
      client_id: clientId, redirect_uri: callback, response_type: "code", code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    }), resource);
    if (!auth) throw new Error("Yetki isteği okunamadı.");
    const code = await approveMcpAuthorization(auth, { id: ids.owner, version: 0 }, ids.unit, { access: "write", subjectIds: null, levelIds: null });
    if (!code) throw new Error("Yetki onaylanamadı.");
    return () => exchangeMcpToken(new URLSearchParams({
      client_id: clientId, grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: callback,
    }), null, resource);
  }
  async function connect(clientId: string) {
    const tokens = await (await authorize(clientId))();
    if (!("access_token" in tokens) || !tokens.access_token) throw new Error("Belirteç alınamadı.");
    return tokens.access_token;
  }
  const works = async (token: string) => !!(await ownerFromMcpToken(token, resource));
  const count = () => prisma.mcpOAuthGrant.count({ where: { userId: ids.owner, ownerId: ids.unit } });

  beforeEach(() => prisma.mcpOAuthGrant.deleteMany());

  it("kullanılmış kod yeniden sunulunca o kodun bağlantısı kapanır, başkasınınki kalır", async () => {
    const other = await connect(await register());
    const exchange = await authorize(await register());
    const first = await exchange();
    if (!("access_token" in first) || !first.access_token) throw new Error("Belirteç alınamadı.");
    expect(await works(first.access_token)).toBe(true);
    expect(await exchange()).toEqual({ error: "invalid_grant" });
    expect(await works(first.access_token)).toBe(false);
    expect(await works(other)).toBe(true);
  });

  it("aynı istemci yeniden bağlanınca eskisi kapanır; onay verilip bağlanılmadıysa kalır", async () => {
    const clientId = await register();
    const old = await connect(clientId);
    const exchange = await authorize(clientId);
    expect(await works(old)).toBe(true);
    expect(await exchange()).toHaveProperty("access_token");
    expect(await works(old)).toBe(false);
    expect(await count()).toBe(1);
  });

  it("en çok 20 bağlantı kalır; en uzun süredir kullanılmayan kapanır", async () => {
    const tokens: string[] = [];
    for (let i = 0; i < 20; i++) tokens.push(await connect(await register()));
    const grants = await prisma.mcpOAuthGrant.findMany({ orderBy: { createdAt: "asc" } });
    await prisma.mcpOAuthGrant.updateMany({ data: { lastUsedAt: new Date() } });
    const hashOf = (t: string) => createHash("sha256").update(t).digest("base64url");
    const stale = grants.find((g) => g.accessHash === hashOf(tokens[7]));
    if (!stale) throw new Error("Bağlantı bulunamadı.");
    await prisma.mcpOAuthGrant.update({ where: { id: stale.id }, data: { lastUsedAt: new Date(Date.now() - 86_400_000) } });
    const last = await connect(await register());
    expect(await count()).toBe(20);
    expect(await works(tokens[7])).toBe(false);
    expect(await works(tokens[0])).toBe(true);
    expect(await works(last)).toBe(true);
  });

  it("yöneticilikten çıkarılıp geri alınan hesabın eski bağlantısı canlanmaz", async () => {
    const token = await connect(await register());
    await createSession(ids.admin, 0);
    await changeMembership(ids.unit, { email: "yonetici@example.test", role: "MEMBER" });
    expect(await count()).toBe(0);
    await changeMembership(ids.unit, { email: "yonetici@example.test", role: "OWNER" });
    expect(await works(token)).toBe(false);
  });
});

describe("sınıfın etüt mesulü", () => {
  const patch = (body: unknown) => PATCH(
    new Request(`http://localhost:3000/api/org/classes/${ids.room}`, { method: "PATCH", headers: { host: "localhost:3000", "content-type": "application/json" }, body: JSON.stringify(body) }),
    { params: Promise.resolve({ id: ids.room }) },
  );
  const room = () => prisma.classroom.findUniqueOrThrow({ where: { id: ids.room } });

  it("etüt mesulü sınıfı düzenler ama mesulünü değiştiremez", async () => {
    await createSession(ids.mesulUser, 0, ids.unit);
    expect((await patch({ name: "9-B" })).status).toBeLessThan(300);
    expect((await patch({ name: "9-C", mentorId: ids.mesul })).status).toBe(403);
    expect(await room()).toMatchObject({ name: "9-B", mentorId: null });
  });

  it("kurum yöneticisi değiştirir", async () => {
    await createSession(ids.owner, 0, ids.unit);
    expect((await patch({ mentorId: ids.mesul })).status).toBeLessThan(300);
    expect((await room()).mentorId).toBe(ids.mesul);
  });
});

describe("basılı bağlantıların kökü", () => {
  it("X-Forwarded-Host yok sayılır", async () => {
    vi.stubEnv("APP_URL", undefined);
    vi.stubEnv("MCP_APP_URL", undefined);
    mocks.headers = { host: "localhost:3000", "x-forwarded-host": "kotu.example" };
    expect(await publicOrigin()).toBe("http://localhost:3000");
    vi.unstubAllEnvs();
  });
});
