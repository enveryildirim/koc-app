import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import {
  accessLinksOf, approveMcpAuthorization, sealLegacyAccessLinks, exchangeMcpToken, issueAccessLink, ownerFromMcpToken, readMcpAuthorization,
  registerMcpClient, signInWithAccessLink, type McpScope,
} from "@/modules/identity/server";
import { manageParentLinks, parentLinkToken, parentReportByToken } from "@/modules/reporting/server";
import { createHomework } from "@/modules/homework/server";
import { createBankServer } from "@/mcp/bank-server";
import { crossSite } from "@/shared/cross-site";
import { openToken, sealToken, tokenHash } from "@/shared/secret-token";
import { prisma } from "@/shared/db";

/*
 * Güvenlik sağlamlaştırma (run-2 §6):
 * - Girişsiz bağlantı anahtarları düz metin saklanmaz, panel yine gösterir; kullanılmayan bağlantı düşer.
 * - Veli bağlantısı yalnız geçerli anahtarla açılır; süresi dolanın yerine yenisi üretilir.
 * - Ezber ödevi yetenek kapalıysa sunucuda reddedilir.
 * - MCP bağlantısı izin ekranında seçilen kapsamla (okuma/yazma, ders, düzey) çalışır.
 * - Başka siteden gelen değiştiren istek (CSRF) reddedilir.
 */

const database = vi.hoisted(() => ({ directory: "", url: "" }));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
  headers: async () => new Headers({ host: "localhost:3000" }),
}));
vi.mock("@/shared/db", async () => {
  const { PrismaClient } = await import("@prisma/client");
  const { mkdtemp, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  database.directory = await mkdtemp(join(tmpdir(), "derstakip-links-"));
  const path = join(database.directory, "links.db");
  await writeFile(path, "");
  database.url = `file:${path}`;
  return { prisma: new PrismaClient({ datasourceUrl: database.url }) };
});

const DAY = 24 * 60 * 60_000;
const ids = { unit: "", owner: "", math: "", physics: "", grade9: "", grade10: "" };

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
  const subject = (name: string, code: string) => prisma.subject.create({ data: { ownerId: ids.unit, name, code, key: name.toLowerCase() } }).then((s) => s.id);
  const level = (name: string, order: number) => prisma.level.create({ data: { ownerId: ids.unit, name, code: name, key: name, order } }).then((l) => l.id);
  ids.math = await subject("Matematik", "MAT");
  ids.physics = await subject("Fizik", "FIZ");
  ids.grade9 = await level("9", 9);
  ids.grade10 = await level("10", 10);
});

afterAll(async () => {
  await prisma.$disconnect();
  await rm(database.directory, { recursive: true, force: true });
});

describe("şifreli anahtar", () => {
  it("şifreli kopya açılır, bozulmuş kopya açılmaz", () => {
    const sealed = sealToken("abc123");
    expect(sealed).not.toContain("abc123");
    expect(openToken(sealed)).toBe("abc123");
    expect(openToken(sealed.slice(0, -2) + (sealed.endsWith("A") ? "BB" : "AA"))).toBeNull();
    expect(openToken("abc123")).toBeNull();
  });

  it("amaçlar ayrı anahtar kullanır: AÖL giriş bilgisi bağlantı anahtarıyla açılmaz", () => {
    const sealed = sealToken("Çğ12ş", "aol-login-seal");
    expect(openToken(sealed, "aol-login-seal")).toBe("Çğ12ş");
    expect(openToken(sealed)).toBeNull();
  });
});

describe("öğretmen giriş bağlantısı", () => {
  it("düz metin saklanmaz, panel gösterir, bağlantı çalışır", async () => {
    const teacher = await prisma.teacher.create({ data: { ownerId: ids.unit, name: "Ali Örnek", branch: "", role: "TEACHER" } });
    const token = await issueAccessLink(ids.unit, { id: teacher.id, name: teacher.name, role: "TEACHER" });
    const row = await prisma.accessLink.findUniqueOrThrow({ where: { teacherId: teacher.id } });
    expect(row.token).toBeNull();
    expect(row.tokenHash).toBe(tokenHash(token));
    expect(JSON.stringify(row)).not.toContain(token);
    expect((await accessLinksOf(ids.unit)).get(teacher.id)).toMatchObject({ token, expired: false });
    await expect(signInWithAccessLink(token)).resolves.toBe("TEACHER");
  });

  it("eski düz metin bağlantı açılışta taşınır ve çalışmaya devam eder", async () => {
    const teacher = await prisma.teacher.create({ data: { ownerId: ids.unit, name: "Eski Örnek", branch: "", role: "TEACHER" } });
    const token = randomBytes(18).toString("base64url");
    await prisma.accessLink.create({ data: { ownerId: ids.unit, teacherId: teacher.id, name: teacher.name, role: "TEACHER", token } });
    expect(await sealLegacyAccessLinks()).toBe(1);
    expect((await prisma.accessLink.findUniqueOrThrow({ where: { teacherId: teacher.id } })).token).toBeNull();
    expect((await accessLinksOf(ids.unit)).get(teacher.id)?.token).toBe(token);
    await expect(signInWithAccessLink(token)).resolves.toBe("TEACHER");
  });

  it("90 gün kullanılmayan bağlantı geçersiz olur", async () => {
    const teacher = await prisma.teacher.create({ data: { ownerId: ids.unit, name: "Veli Örnek", branch: "", role: "TEACHER" } });
    const token = await issueAccessLink(ids.unit, { id: teacher.id, name: teacher.name, role: "TEACHER" });
    await prisma.accessLink.update({ where: { teacherId: teacher.id }, data: { createdAt: new Date(Date.now() - 91 * DAY), lastUsedAt: null } });
    await expect(signInWithAccessLink(token)).resolves.toBeNull();
    expect((await accessLinksOf(ids.unit)).get(teacher.id)).toMatchObject({ expired: true });
  });
});

describe("veli bağlantısı", () => {
  it("özetle saklanır; 180 gün açılmayan bağlantı düşer ve paylaşınca yenisi üretilir", async () => {
    const student = await prisma.student.create({ data: { ownerId: ids.unit, studentNo: "101", firstName: "Ayşe", lastName: "Örnek" } });
    const first = String((await manageParentLinks(ids.unit, { action: "share", studentIds: [student.id] }))[student.id].token);
    const row = await prisma.student.findUniqueOrThrow({ where: { id: student.id } });
    expect(row.parentToken).toBeNull();
    expect(row.parentTokenHash).toBe(tokenHash(first));
    expect(parentLinkToken(row)).toBe(first);
    // Geçerli bağlantı yeniden paylaşılınca aynı kalır
    expect((await manageParentLinks(ids.unit, { action: "share", studentIds: [student.id] }))[student.id].token).toBe(first);

    await prisma.student.update({ where: { id: student.id }, data: { parentSharedAt: new Date(Date.now() - 181 * DAY), parentViewedAt: null } });
    await expect(parentReportByToken(first, "2026-12-01", "2026-12-15", null)).resolves.toBeNull();
    expect(parentLinkToken(await prisma.student.findUniqueOrThrow({ where: { id: student.id } }))).toBeNull();
    const second = (await manageParentLinks(ids.unit, { action: "share", studentIds: [student.id] }))[student.id].token;
    expect(second).toEqual(expect.any(String));
    expect(second).not.toBe(first);

    await manageParentLinks(ids.unit, { action: "revoke", studentIds: [student.id] });
    expect(await prisma.student.findUniqueOrThrow({ where: { id: student.id } })).toMatchObject({ parentTokenHash: null, parentTokenSealed: null });
  });
});

describe("yetenek kısıtları", () => {
  it("ezber yeteneği kapalı birimde ezber ödevi açılmaz", async () => {
    await expect(createHomework(ids.unit, { kind: "MEMORIZATION", subject: "Matematik", title: "Ezber", dueDate: "2026-12-20", classroomId: "yok" }))
      .rejects.toMatchObject({ kind: "forbidden" });
  });
});

describe("MCP yetki kapsamı", () => {
  const resource = "https://ders.example/api/mcp";
  const callback = "http://127.0.0.1:4000/callback";

  async function connect(scope: McpScope) {
    const client = await registerMcpClient({ client_name: "Claude", redirect_uris: [callback], token_endpoint_auth_method: "none" });
    if (!client) throw new Error("İstemci kaydedilemedi.");
    const verifier = randomBytes(32).toString("base64url");
    const auth = await readMcpAuthorization(new URLSearchParams({
      client_id: client.client_id, redirect_uri: callback, response_type: "code", code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    }), resource);
    if (!auth) throw new Error("Yetki isteği okunamadı.");
    const code = await approveMcpAuthorization(auth, { id: ids.owner, version: 0 }, ids.unit, scope);
    if (!code) throw new Error("Yetki onaylanamadı.");
    const tokens = await exchangeMcpToken(new URLSearchParams({
      client_id: client.client_id, grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: callback,
    }), null, resource);
    if (!("access_token" in tokens) || !tokens.access_token) throw new Error("Belirteç alınamadı.");
    const connection = await ownerFromMcpToken(tokens.access_token, resource);
    if (!connection) throw new Error("Bağlantı okunamadı.");
    return connection;
  }

  async function tools(connection: Awaited<ReturnType<typeof connect>>) {
    const server = await createBankServer({ ownerId: async () => connection.id, appUrl: "https://ders.example", localFiles: false, scope: connection.scope, by: connection.by });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "1" });
    await Promise.all([server.connect(a), client.connect(b)]);
    return client;
  }

  it("yalnız okuma bağlantısına yazma araçları verilmez", async () => {
    const connection = await connect({ access: "read", subjectIds: null, levelIds: null });
    expect(connection).toMatchObject({ scope: { access: "read" }, by: "Yönetici · Claude" });
    const names = (await (await tools(connection)).listTools()).tools.map((t) => t.name);
    expect(names).toContain("search_questions");
    expect(names).not.toContain("add_questions");
    expect(names).not.toContain("update_questions");
  });

  it("ders ve düzey sınırı dışındaki sorular görünmez", async () => {
    const item = (subject: string, subjectId: string, grade: string, levelId: string, text: string) => prisma.questionItem.create({
      data: { ownerId: ids.unit, subject, subjectId, grade, levelId, type: "OPEN", content: JSON.stringify({ stem: text }), text, searchText: text },
    });
    await item("Matematik", ids.math, "9", ids.grade9, "kapsamda soru");
    await item("Fizik", ids.physics, "9", ids.grade9, "başka ders");
    await item("Matematik", ids.math, "10", ids.grade10, "başka düzey");
    const connection = await connect({ access: "write", subjectIds: [ids.math], levelIds: [ids.grade9] });
    const client = await tools(connection);

    const found = await client.callTool({ name: "search_questions", arguments: {} });
    const text = (found.content as { text: string }[])[0].text;
    expect(text).toContain("kapsamda soru");
    expect(text).not.toContain("başka ders");
    expect(text).not.toContain("başka düzey");

    const context = JSON.parse((await client.callTool({ name: "get_bank_context", arguments: {} }) as { content: { text: string }[] }).content[0].text);
    expect(context.subjects).toEqual(["Matematik"]);
    expect(context.grades).toEqual(["9"]);

    const outside = await client.callTool({ name: "add_questions", arguments: { questions: [{ type: "OPEN", stem: "Soru?", subject: "Fizik", grade: "9", basis: "original", explanation: "x", confirmedNew: true }] } });
    expect(outside.isError).toBe(true);
    expect(await prisma.questionItem.count({ where: { ownerId: ids.unit, subject: "Fizik" } })).toBe(1);
  });

  it("eklenen sorunun benzerleri yalnız kapsamdan bildirilir", async () => {
    const stem = "Bir dik üçgenin dik kenarları verildiğinde hipotenüs uzunluğu nasıl bulunur açıklayınız";
    const add = async (levelIds: string[] | null) => {
      const client = await tools(await connect({ access: "write", subjectIds: null, levelIds }));
      const r = await client.callTool({ name: "add_questions", arguments: { questions: [{ type: "OPEN", stem, subject: "Matematik", grade: "9", basis: "original", explanation: "x" }] } });
      expect(r.isError).toBeFalsy();
      return JSON.parse((r.content as { text: string }[])[0].text);
    };
    const hidden = await prisma.questionItem.create({
      data: { ownerId: ids.unit, subject: "Matematik", subjectId: ids.math, grade: "10", levelId: ids.grade10, type: "OPEN", content: JSON.stringify({ stem }), text: stem },
    });
    const limited = await add([ids.grade9]);
    expect(limited).toMatchObject({ created: 1, similar: [], duplicates: [] });
    expect(JSON.stringify((await add(null)).similar)).toContain(hidden.id);
  });
});

describe("CSRF denetimi", () => {
  const req = (headers: Record<string, string>) => new Request("http://localhost:3000/api/auth/login", { method: "POST", headers: { host: "localhost:3000", ...headers } });
  it("başka siteden gelen isteği ayırır", () => {
    expect(crossSite(req({ "sec-fetch-site": "cross-site" }))).toBe(true);
    expect(crossSite(req({ "sec-fetch-site": "same-site" }))).toBe(true);
    expect(crossSite(req({ "sec-fetch-site": "same-origin" }))).toBe(false);
    expect(crossSite(req({ origin: "https://kotu.example" }))).toBe(true);
    expect(crossSite(req({ origin: "null" }))).toBe(true);
    expect(crossSite(req({ origin: "http://localhost:3000" }))).toBe(false);
    expect(crossSite(req({}))).toBe(false);
  });
});
