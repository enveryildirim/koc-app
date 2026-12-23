import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  acceptInvite, approveMcpAuthorization, endAccountAccess, exchangeMcpToken, openMentorAccount, ownerFromMcpToken,
  readMcpAuthorization, registerMcpClient, renewMentorInvite,
} from "@/modules/identity/server";
import { prisma } from "@/shared/db";

/*
 * Hesap güvenliği (güvenlik denetimi run-2 bulguları):
 * - Birim, şifresini kendi daveti belirlemediği (sahipsiz) bir hesabı mesul olarak bağlayıp şifresini sıfırlayamaz.
 * - "Tüm cihazlardan çık" ve davetle şifre belirleme hesabın onayladığı yapay zekâ bağlantılarını da kapatır.
 */

const database = vi.hoisted(() => ({ directory: "", url: "" }));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("@/shared/db", async () => {
  const { PrismaClient } = await import("@prisma/client");
  const { mkdtemp, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  database.directory = await mkdtemp(join(tmpdir(), "derstakip-account-"));
  const path = join(database.directory, "account.db");
  await writeFile(path, "");
  database.url = `file:${path}`;
  return { prisma: new PrismaClient({ datasourceUrl: database.url }) };
});

const ids = { unit: "", owner: "" };
const mentor = (name: string) =>
  prisma.teacher.create({ data: { ownerId: ids.unit, name, branch: "", role: "MENTOR" } }).then((t) => ({ id: t.id, name, role: "MENTOR" }));

beforeAll(async () => {
  const cli = createRequire(import.meta.url).resolve("prisma/build/index.js");
  const schema = fileURLToPath(new URL("../../prisma/schema.prisma", import.meta.url));
  await promisify(execFile)(process.execPath, [cli, "migrate", "deploy", "--schema", schema], {
    env: { ...process.env, DATABASE_URL: database.url, CHECKPOINT_DISABLE: "1" },
  });
  const group = await prisma.institutionGroup.create({ data: { name: "Örnek Kurum" } });
  ids.unit = (await prisma.institution.create({ data: { name: "Örnek Lise", type: "HIGH_SCHOOL", groupId: group.id } })).id;
  ids.owner = (await prisma.user.create({ data: { name: "Yönetici", email: "yonetici@example.test", passwordHash: "-" } })).id;
  await prisma.institutionMembership.create({ data: { userId: ids.owner, institutionId: ids.unit, role: "OWNER" } });
});

afterAll(async () => {
  await prisma.$disconnect();
  await rm(database.directory, { recursive: true, force: true });
});

describe("mesul hesabının şifresi", () => {
  it("birim, kendi davetiyle açtığı hesabın şifresini belirletir ve sıfırlatır", async () => {
    const teacher = await mentor("Fatma Örnek");
    const { token } = await openMentorAccount(ids.unit, teacher, { email: "fatma@example.test" });
    expect(token).toEqual(expect.any(String));
    await expect(acceptInvite({ token, password: "ilk-sifre-1" })).resolves.toEqual({ redirectTo: "/kurum" });

    const user = await prisma.user.findUniqueOrThrow({ where: { email: "fatma@example.test" } });
    const reset = await renewMentorInvite(ids.unit, teacher.id);
    await acceptInvite({ token: reset.token, password: "yeni-sifre-2" });
    const after = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(after.passwordHash).not.toBe(user.passwordHash);
    expect(after.sessionVersion).toBe(user.sessionVersion + 1);
  });

  it("sahipsiz, şifresi olan hesabı mesul olarak bağlayan birim şifresini sıfırlayamaz", async () => {
    const orphan = await prisma.user.create({ data: { name: "Sahipsiz", email: "sahipsiz@example.test", passwordHash: "kendi-sifresi" } });
    const teacher = await mentor("Sahipsiz Örnek");
    await expect(openMentorAccount(ids.unit, teacher, { email: orphan.email })).resolves.toEqual({ token: null });
    await expect(renewMentorInvite(ids.unit, teacher.id)).rejects.toMatchObject({ message: expect.stringContaining("buradan sıfırlanamaz") });

    // Önceden kalmış bir davet bağlantısı da şifreyi değiştiremez
    const token = randomBytes(24).toString("base64url");
    await prisma.invite.create({
      data: {
        userId: orphan.id, institutionId: ids.unit, expiresAt: new Date(Date.now() + 86_400_000),
        tokenHash: createHash("sha256").update(token).digest("hex"),
      },
    });
    await expect(acceptInvite({ token, password: "ele-gecir-123" })).rejects.toMatchObject({ message: expect.stringContaining("buradan sıfırlanamaz") });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: orphan.id } })).passwordHash).toBe("kendi-sifresi");
  });
});

describe("yapay zekâ bağlantıları", () => {
  const resource = "https://ders.example/api/mcp";
  const callback = "http://127.0.0.1:4000/callback";

  async function request() {
    const client = await registerMcpClient({ redirect_uris: [callback], token_endpoint_auth_method: "none" });
    if (!client) throw new Error("İstemci kaydedilemedi.");
    const verifier = randomBytes(32).toString("base64url");
    const auth = await readMcpAuthorization(new URLSearchParams({
      client_id: client.client_id, redirect_uri: callback, response_type: "code", code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    }), resource);
    if (!auth) throw new Error("Yetki isteği okunamadı.");
    return { client, verifier, auth };
  }
  const versionOf = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id } })).sessionVersion;
  const approve = (auth: Awaited<ReturnType<typeof request>>["auth"], version: number) =>
    approveMcpAuthorization(auth, { id: ids.owner, version }, ids.unit, { access: "write", subjectIds: null, levelIds: null });

  async function connect() {
    const { client, verifier, auth } = await request();
    const code = await approve(auth, await versionOf(ids.owner));
    if (!code) throw new Error("Yetki onaylanamadı.");
    const tokens = await exchangeMcpToken(new URLSearchParams({
      client_id: client.client_id, grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: callback,
    }), null, resource);
    if (!("access_token" in tokens) || !tokens.access_token || !tokens.refresh_token) throw new Error("Belirteç alınamadı.");
    return { clientId: client.client_id, access_token: tokens.access_token, refresh_token: tokens.refresh_token };
  }

  it("hesabın bütün erişimi kapanınca bağlantı da kapanır", async () => {
    const { clientId, access_token, refresh_token } = await connect();
    await expect(ownerFromMcpToken(access_token, resource)).resolves.toMatchObject({ id: ids.unit, by: "Yönetici · MCP istemcisi" });

    await endAccountAccess(ids.owner);

    await expect(ownerFromMcpToken(access_token, resource)).resolves.toBeNull();
    await expect(exchangeMcpToken(new URLSearchParams({ client_id: clientId, grant_type: "refresh_token", refresh_token }), null, resource))
      .resolves.toEqual({ error: "invalid_grant" });
    expect(await prisma.mcpOAuthGrant.count({ where: { userId: ids.owner } })).toBe(0);
  });

  it("izin onaylanırken oturum kapatılırsa bağlantı açılmaz", async () => {
    const { auth } = await request();
    const version = await versionOf(ids.owner);
    await endAccountAccess(ids.owner);
    await expect(approve(auth, version)).resolves.toBeNull();
    expect(await prisma.mcpOAuthGrant.count({ where: { userId: ids.owner } })).toBe(0);
    await expect(approve(auth, version + 1)).resolves.toEqual(expect.any(String));
  });

  it("aynı anda gelen onay ve oturum kapatma geride bağlantı bırakmaz", async () => {
    for (let i = 0; i < 10; i++) {
      const { auth } = await request();
      const version = await versionOf(ids.owner);
      await Promise.all(i % 2 ? [approve(auth, version), endAccountAccess(ids.owner)] : [endAccountAccess(ids.owner), approve(auth, version)]);
      expect(await prisma.mcpOAuthGrant.count({ where: { userId: ids.owner } })).toBe(0);
    }
  });
});
