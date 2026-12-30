import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  addInstitutionToGroup, createInstitutionGroup, deleteInstitutionGroup, institutionProfile, listInstitutionsForAdmin,
  requireCapability, updateInstitution,
} from "@/modules/identity/server";
import { POST as createPersonalizedExam } from "@/app/api/org/exams/personalized/route";
import { prisma } from "@/shared/db";

/** Kurum (InstitutionGroup) > birim (Institution) ve birim türü: kurum türleri planı, Aşama 1. */

const database = vi.hoisted(() => ({ handle: null as null | import("./test-db").TestDatabase }));
/** Oturum: testte platform yöneticisi; `owner` verilince kurum paneli API'leri o birimin yöneticisiyle çağrılır. */
const session = vi.hoisted(() => ({ owner: null as string | null }));

vi.mock("server-only", () => ({}));
vi.mock("@/shared/db", async () => {
  const { createTestDatabase } = await import("./test-db");
  const handle = createTestDatabase("groups");
  database.handle = handle;
  return { prisma: handle.prisma };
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
  await database.handle?.migrate();
}, 30_000);

afterAll(async () => {
  await database.handle?.cleanup();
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

  it("tür değişince yalnızca tür yazılır, geri alınınca ilk hâline döner; birim kurumunda kalır", async () => {
    const group = await createInstitutionGroup({ name: "Tür Kurumu" });
    const { id } = await addInstitutionToGroup(group.id, { name: "Tür AÖL", type: "OPEN_HIGH_SCHOOL" });
    await updateInstitution(id, { features: { commonExams: true } });
    const before = (await prisma.institution.findUniqueOrThrow({ where: { id } })).features;

    await updateInstitution(id, { type: "INTERNAL_COURSES" });
    expect((await institutionProfile(id)).capabilities.periodCourses).toBe(false);
    expect((await prisma.institution.findUniqueOrThrow({ where: { id } })).features).toBe(before);
    await updateInstitution(id, { type: "OPEN_HIGH_SCHOOL" });
    expect(await institutionProfile(id)).toMatchObject({ type: "OPEN_HIGH_SCHOOL", capabilities: { periodCourses: true, commonExams: true } });

    // Başka kuruma taşıma yok: gövdedeki groupId yok sayılır
    const other = await createInstitutionGroup({ name: "Başka Kurum" });
    await updateInstitution(id, { groupId: other.id });
    expect((await institutionProfile(id)).group.id).toBe(group.id);
    await deleteInstitutionGroup(other.id);
    await expect(updateInstitution(id, { type: "GENERAL" })).rejects.toMatchObject({ kind: "invalid" });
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
