import { execFile } from "node:child_process";
import { rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  addInstitutionToGroup, createInstitution, createInstitutionGroup, deleteInstitutionGroup, institutionProfile, listInstitutionsForAdmin,
  requireCapability, updateInstitution,
} from "@/modules/identity/server";
import { POST as createPersonalizedExam } from "@/app/api/org/exams/personalized/route";
import { prisma } from "@/shared/db";

/** Kurum (InstitutionGroup) > birim (Institution) ve birim türü: kurum türleri planı, Aşama 1. */

const database = vi.hoisted(() => ({ directory: "", url: "" }));
/** Oturum: testte platform yöneticisi; `owner` verilince kurum paneli API'leri o birimin yöneticisiyle çağrılır. */
const session = vi.hoisted(() => ({ owner: null as string | null }));

vi.mock("server-only", () => ({}));
vi.mock("@/shared/db", async () => {
  const { PrismaClient } = await import("@prisma/client");
  const { mkdtemp, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  database.directory = await mkdtemp(join(tmpdir(), "derstakip-groups-"));
  const path = join(database.directory, "groups.db");
  await writeFile(path, "");
  database.url = `file:${path}`;
  return { prisma: new PrismaClient({ datasourceUrl: database.url }) };
});
vi.mock("@/modules/identity/internal/session", async (original) => {
  const actual = await original<typeof import("@/modules/identity/internal/session")>();
  const account = { id: "admin", name: "Yönetici", email: "yonetici@example.test" };
  return {
    ...actual,
    getSession: async () => ({ account, ownerId: null, staff: null, active: null, institutions: [], admin: true }),
  };
});
vi.mock("@/modules/identity/internal/tenant", async (original) => ({
  ...await original<typeof import("@/modules/identity/internal/tenant")>(),
  ownerOrThrow: async () => {
    if (!session.owner) throw new Error("Testte kurum oturumu açılmadı.");
    return session.owner;
  },
}));

beforeAll(async () => {
  const cli = createRequire(import.meta.url).resolve("prisma/build/index.js");
  const schema = fileURLToPath(new URL("../../prisma/schema.prisma", import.meta.url));
  await promisify(execFile)(process.execPath, [cli, "migrate", "deploy", "--schema", schema], {
    env: { ...process.env, DATABASE_URL: database.url, CHECKPOINT_DISABLE: "1" },
  });
}, 20_000);

afterAll(async () => {
  await prisma.$disconnect();
  await rm(database.directory, { recursive: true, force: true });
});

async function user(email: string) {
  return prisma.user.create({ data: { name: email, email, passwordHash: "x" } });
}

describe("kurum ve birim", () => {
  it("yeni birim kurumun yöneticilerini alır; üye ve mesul kopyalanmaz", async () => {
    const group = await createInstitutionGroup({ name: "  Örnek   Kurum " });
    expect(group.name).toBe("Örnek Kurum");
    const first = await addInstitutionToGroup(group.id, { name: "Örnek Lise", type: "HIGH_SCHOOL" });
    expect(first.owners).toBe(0);
    const owner = await user("sahip@example.test");
    const member = await user("uye@example.test");
    await prisma.institutionMembership.createMany({
      data: [{ userId: owner.id, institutionId: first.id, role: "OWNER" }, { userId: member.id, institutionId: first.id, role: "MEMBER" }],
    });

    const second = await addInstitutionToGroup(group.id, { name: "Örnek AÖL", type: "OPEN_HIGH_SCHOOL" });
    expect(second.owners).toBe(1);
    expect(await prisma.institutionMembership.findMany({ where: { institutionId: second.id }, select: { userId: true, role: true } }))
      .toEqual([{ userId: owner.id, role: "OWNER" }]);
    const profile = await institutionProfile(second.id);
    expect(profile).toMatchObject({ type: "OPEN_HIGH_SCHOOL", group: { id: group.id, name: "Örnek Kurum" } });
    expect(profile.capabilities.periodCourses).toBe(true);

    await expect(addInstitutionToGroup(group.id, { name: "Karma", type: "GENERAL" })).rejects.toMatchObject({ kind: "invalid" });
    await expect(deleteInstitutionGroup(group.id)).rejects.toMatchObject({ kind: "conflict" });
  });

  it("atanmamış kayıt bugünkü gibi çalışır, kuruma bağlanınca verisi ve ayarı kalır", async () => {
    const legacy = await createInstitution({ name: "Eski Kayıt" });
    await prisma.institution.update({ where: { id: legacy.id }, data: { features: JSON.stringify({ periodCourses: true }) } });
    expect(await institutionProfile(legacy.id)).toMatchObject({ type: null, group: null, capabilities: { periodCourses: true, commonExams: true, schoolRecords: false } });

    // Tür kurumsuz seçilmez; kurum türsüz bağlanmaz
    await expect(updateInstitution(legacy.id, { type: "OPEN_HIGH_SCHOOL" })).rejects.toMatchObject({ kind: "invalid" });
    const group = await createInstitutionGroup({ name: "Bağlanan Kurum" });
    await expect(updateInstitution(legacy.id, { groupId: group.id })).rejects.toMatchObject({ kind: "invalid" });

    await updateInstitution(legacy.id, { groupId: group.id, type: "OPEN_HIGH_SCHOOL" });
    expect(await institutionProfile(legacy.id)).toMatchObject({ type: "OPEN_HIGH_SCHOOL", group: { name: "Bağlanan Kurum" }, capabilities: { periodCourses: true } });
    const other = await createInstitutionGroup({ name: "Başka Kurum" });
    await expect(updateInstitution(legacy.id, { groupId: other.id })).rejects.toMatchObject({ kind: "conflict" });
    await deleteInstitutionGroup(other.id);

    // Tür değişince yalnızca tür yazılır; geri alınınca ilk hâline döner
    const before = (await prisma.institution.findUniqueOrThrow({ where: { id: legacy.id } })).features;
    await updateInstitution(legacy.id, { type: "INTERNAL_COURSES" });
    expect((await institutionProfile(legacy.id)).capabilities.periodCourses).toBe(false);
    expect((await prisma.institution.findUniqueOrThrow({ where: { id: legacy.id } })).features).toBe(before);
    await updateInstitution(legacy.id, { type: "OPEN_HIGH_SCHOOL" });
    expect((await institutionProfile(legacy.id)).capabilities.periodCourses).toBe(true);
  });

  it("yetenek ayarı yalnızca varsayılandan farkı saklar; bilinmeyen yetenek reddedilir", async () => {
    const group = await createInstitutionGroup({ name: "Ayar Kurumu" });
    const { id } = await addInstitutionToGroup(group.id, { name: "Ayar AÖL", type: "OPEN_HIGH_SCHOOL" });
    await updateInstitution(id, { features: { periodCourses: true, commonExams: true, homework: false } });
    expect(JSON.parse((await prisma.institution.findUniqueOrThrow({ where: { id } })).features)).toEqual({ commonExams: true });
    await expect(updateInstitution(id, { features: { unknown: true } })).rejects.toMatchObject({ kind: "invalid" });

    const { institutions, groups } = await listInstitutionsForAdmin();
    expect(groups.map((g) => g.name)).toContain("Ayar Kurumu");
    expect(institutions.find((i) => i.id === id)).toMatchObject({ type: "OPEN_HIGH_SCHOOL", groupId: group.id, features: { commonExams: true } });
  });

  it("kapalı yetenekte yazma isteği 403 döner", async () => {
    const group = await createInstitutionGroup({ name: "Kapalı Kurum" });
    const { id } = await addInstitutionToGroup(group.id, { name: "Kapalı Lise", type: "HIGH_SCHOOL" });
    await expect(requireCapability(id, "periodCourses")).rejects.toMatchObject({ kind: "forbidden" });

    session.owner = id;
    try {
      const response = await createPersonalizedExam(new Request("http://test/api/org/exams/personalized", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ institutionId: id }),
      }), undefined);
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: "Dönem dersleri bu kurumda kapalı." });
    } finally {
      session.owner = null;
    }
  });
});
