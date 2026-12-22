import { execFile } from "node:child_process";
import { rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  acceptInvite, changeMembership, createSession, getSession, issuePasswordLink, login, lookupInvite, openMentorAccount, renewMentorInvite,
  switchInstitution,
} from "@/modules/identity/server";
import { solutionsByToken } from "@/modules/exams/server";
import { agentUpdate, updateItems } from "@/modules/question-bank/server";
import { tokenHash } from "@/shared/secret-token";
import { prisma } from "@/shared/db";

/*
 * Güvenlik denetimi run-3:
 * - Şifresini bir birimin daveti belirlemiş hesap, kişi platform yöneticisinin bağlantısıyla yeni şifre belirlemeden başka birime bağlanmaz.
 * - Kapatılmış oturum, o sırada süren istekle yenilenemez.
 * - Yapay zekânın doldurduğu cevap ve çözüm onaya kadar çözüm sayfasında görünmez.
 */

const database = vi.hoisted(() => ({ directory: "", url: "" }));
const jar = vi.hoisted(() => new Map<string, string>());

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));
vi.mock("@/shared/db", async () => {
  const { PrismaClient } = await import("@prisma/client");
  const { mkdtemp, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  database.directory = await mkdtemp(join(tmpdir(), "derstakip-linking-"));
  const path = join(database.directory, "linking.db");
  await writeFile(path, "");
  database.url = `file:${path}`;
  return { prisma: new PrismaClient({ datasourceUrl: database.url }) };
});

const ids = { a: "", b: "", admin: "" };
const ELSEWHERE = { kind: "conflict", message: expect.stringContaining("başka bir birimde belirlenmiş") };
const mentor = (ownerId: string, name: string) =>
  prisma.teacher.create({ data: { ownerId, name, branch: "", role: "MENTOR" } }).then((t) => ({ id: t.id, name, role: "MENTOR" }));

async function asAdmin() {
  const { sessionVersion } = await prisma.user.findUniqueOrThrow({ where: { id: ids.admin } });
  await createSession(ids.admin, sessionVersion);
}

/** A biriminin davetiyle şifresi belirlenmiş mesul. */
async function mentorOfA(email: string) {
  const teacher = await mentor(ids.a, "Ali Örnek");
  const { token } = await openMentorAccount(ids.a, teacher, { email });
  await acceptInvite({ token, password: "a-biriminin-bildigi" });
  jar.clear();
  return { teacher, user: await prisma.user.findUniqueOrThrow({ where: { email } }) };
}

beforeAll(async () => {
  const cli = createRequire(import.meta.url).resolve("prisma/build/index.js");
  const schema = fileURLToPath(new URL("../../prisma/schema.prisma", import.meta.url));
  await promisify(execFile)(process.execPath, [cli, "migrate", "deploy", "--schema", schema], {
    env: { ...process.env, DATABASE_URL: database.url, CHECKPOINT_DISABLE: "1" },
  });
  const group = await prisma.institutionGroup.create({ data: { name: "Örnek Kurum" } });
  const unit = (name: string) => prisma.institution.create({ data: { name, type: "HIGH_SCHOOL", groupId: group.id } }).then((i) => i.id);
  ids.a = await unit("A Birimi");
  ids.b = await unit("B Birimi");
  ids.admin = (await prisma.user.create({ data: { name: "Platform", email: "platform@example.test", passwordHash: "-", platformAdmin: { create: { id: 1 } } } })).id;
});

beforeEach(() => jar.clear());

afterAll(async () => {
  await prisma.$disconnect();
  await rm(database.directory, { recursive: true, force: true });
});

describe("şifresini başka birimin belirlediği hesap", () => {
  it("başka birime ancak kişi yeni şifresini belirleyince bağlanır", async () => {
    const email = "ali@example.test";
    const { teacher, user } = await mentorOfA(email);
    const atB = await mentor(ids.b, "Ali Örnek");
    await asAdmin();

    await expect(changeMembership(ids.b, { email, role: "OWNER" })).rejects.toMatchObject(ELSEWHERE);
    await expect(openMentorAccount(ids.b, atB, { email })).rejects.toMatchObject(ELSEWHERE);
    expect(await prisma.institutionMembership.count({ where: { userId: user.id, institutionId: ids.b } })).toBe(0);
    // Kendi biriminde yetki değişebilir
    await expect(changeMembership(ids.a, { email, role: "OWNER" })).resolves.toBeUndefined();

    const { token } = await issuePasswordLink({ email });
    await expect(lookupInvite(token)).resolves.toMatchObject({ email, institution: null, reset: true });
    await expect(acceptInvite({ token, password: "kisinin-kendi-sifresi" })).resolves.toEqual({ redirectTo: "/kurum" });
    await expect(acceptInvite({ token, password: "ikinci-kullanim" })).rejects.toMatchObject({ kind: "invalid" });
    await expect(login({ email, password: "a-biriminin-bildigi" })).rejects.toMatchObject({ kind: "unauthorized" });

    await asAdmin();
    await expect(changeMembership(ids.b, { email, role: "OWNER" })).resolves.toBeUndefined();
    await expect(renewMentorInvite(ids.a, teacher.id)).rejects.toBeTruthy();
  });

  it("birimden çıkarılsa da şifre o biriminki sayılır; var olan üyelikte yetki düşürülebilir", async () => {
    const email = "veli@example.test";
    const { user } = await mentorOfA(email);
    await prisma.institutionMembership.deleteMany({ where: { userId: user.id } });
    await asAdmin();
    await expect(changeMembership(ids.b, { email, role: "MEMBER" })).rejects.toMatchObject(ELSEWHERE);

    await prisma.institutionMembership.create({ data: { userId: user.id, institutionId: ids.b, role: "OWNER" } });
    await expect(changeMembership(ids.b, { email, role: "MEMBER" })).resolves.toBeUndefined();
    await expect(changeMembership(ids.b, { email, role: "OWNER" })).rejects.toMatchObject(ELSEWHERE);
  });

  it("şifre bağlantısı verilince birimin elindeki davet geçersiz kalır", async () => {
    const email = "hasan@example.test";
    const { teacher } = await mentorOfA(email);
    const old = await renewMentorInvite(ids.a, teacher.id);
    await asAdmin();
    const { token } = await issuePasswordLink({ email });
    await acceptInvite({ token, password: "kisinin-kendi-sifresi" });
    await expect(acceptInvite({ token: old.token, password: "geri-alma-denemesi" })).rejects.toMatchObject({ kind: "invalid" });
    await expect(renewMentorInvite(ids.a, teacher.id)).rejects.toMatchObject({ kind: "conflict" });
  });

  it("şifre bağlantısını yalnız platform yöneticisi verir", async () => {
    await expect(issuePasswordLink({ email: "platform@example.test" })).rejects.toMatchObject({ kind: "unauthorized" });
    const { user } = await mentorOfA("mehmet@example.test");
    await createSession(user.id, user.sessionVersion, ids.a);
    await expect(issuePasswordLink({ email: "platform@example.test" })).rejects.toMatchObject({ kind: "forbidden" });
  });
});

describe("tüm cihazlardan çık", () => {
  it("birim değiştirme isteği sürerken oturum kapatılırsa yenilenen çerez geçersizdir", async () => {
    const user = await prisma.user.create({ data: { name: "Ömer", email: "omer@example.test", passwordHash: "-" } });
    await prisma.institutionMembership.create({ data: { userId: user.id, institutionId: ids.a, role: "OWNER" } });
    await createSession(user.id, 0, ids.a);
    // Oturum doğrulandıktan sonra, çerez yenilenmeden önce (son görülme yazılırken) "Tüm cihazlardan çık" denmiş gibi sürüm artar
    await prisma.$executeRawUnsafe(`CREATE TRIGGER logout_all AFTER UPDATE OF "lastSeenAt" ON "InstitutionMembership"
      BEGIN UPDATE "User" SET "sessionVersion" = "sessionVersion" + 1 WHERE "id" = NEW."userId"; END`);
    await switchInstitution(ids.a);
    await prisma.$executeRawUnsafe("DROP TRIGGER logout_all");
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).sessionVersion).toBe(1);
    await expect(getSession()).resolves.toBeNull();
    await createSession(user.id, 1, ids.a);
    await expect(getSession()).resolves.toMatchObject({ account: { id: user.id }, version: 1 });
  });
});

describe("yapay zekânın doldurduğu cevap ve çözüm", () => {
  it("onaya kadar çözüm sayfasında görünmez, öğretmenin çözümü görünür kalır", async () => {
    const question = (data: { answer?: string; explanation?: string }) => prisma.questionItem.create({
      data: { ownerId: ids.a, subject: "Matematik", grade: "9", type: "OPEN", content: JSON.stringify({ stem: "Soru" }), text: "Soru", ...data },
    });
    const empty = await question({});
    const own = await question({ answer: "öğretmen cevabı", explanation: "öğretmen çözümü" });
    await prisma.exam.create({
      data: {
        ownerId: ids.a, name: "Yaprak", date: new Date("2026-12-22"), type: "OTHER", purpose: "WORKSHEET", solutionsOpen: true, solutionTokenHash: tokenHash("cozum-anahtari"),
        sections: JSON.stringify([{ name: "Matematik", count: 2, keyA: "  ", keyB: "", items: [empty.id, own.id] }]),
      },
    });
    const shown = async () => {
      const s = await solutionsByToken("cozum-anahtari");
      return s.state === "open" ? s.sections.flatMap((x) => x.questions.map((q) => [q.answer, q.explanation])) : s.state;
    };

    await agentUpdate(ids.a, [{ id: empty.id, answer: "yz cevabı", explanation: "yz çözümü" }, { id: own.id, level: "Bilgi" }]);
    expect(await shown()).toEqual([["", ""], ["öğretmen cevabı", "öğretmen çözümü"]]);

    await updateItems(ids.a, { ids: [empty.id], set: { approved: true } });
    expect(await shown()).toEqual([["yz cevabı", "yz çözümü"], ["öğretmen cevabı", "öğretmen çözümü"]]);
    // Onaylanan çözüm, yapay zekâ sonra başka alan doldurunca yeniden gizlenmez
    await agentUpdate(ids.a, [{ id: empty.id, level: "Bilgi" }]);
    expect((await shown())[0]).toEqual(["yz cevabı", "yz çözümü"]);
  });
});
