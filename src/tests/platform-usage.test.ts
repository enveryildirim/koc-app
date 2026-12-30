import { SignJWT } from "jose";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getSession } from "@/modules/identity/server";
import { platformUsage } from "@/modules/reporting/server";
import { prisma } from "@/shared/db";

/** Yönetim > Kullanım: birim başına son giriş ve son 30 günün kayıt sayıları. */

const database = vi.hoisted(() => ({ handle: null as null | import("./test-db").TestDatabase }));
const cookie = vi.hoisted(() => ({ value: "" }));

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...await original<typeof import("react")>(), cache: <T,>(fn: T) => fn }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (cookie.value ? { value: cookie.value } : undefined), set: () => {}, delete: () => {} }) }));
vi.mock("@/shared/db", async () => {
  const { createTestDatabase } = await import("./test-db");
  const handle = createTestDatabase("usage");
  database.handle = handle;
  return { prisma: handle.prisma };
});

const ids = { active: "", idle: "", owner: "" };

beforeAll(async () => {
  await database.handle?.migrate();
  const group = await prisma.institutionGroup.create({ data: { name: "Örnek Kurum" } });
  ids.active = (await prisma.institution.create({ data: { name: "Kullanan Birim", type: "HIGH_SCHOOL", groupId: group.id } })).id;
  ids.idle = (await prisma.institution.create({ data: { name: "Boş Birim", type: "INTERNAL_COURSES", groupId: group.id } })).id;
  ids.owner = (await prisma.user.create({ data: { name: "Yönetici", email: "yonetici@example.test", passwordHash: "-" } })).id;
  await prisma.institutionMembership.create({ data: { userId: ids.owner, institutionId: ids.active, role: "OWNER" } });
  await prisma.student.create({ data: { ownerId: ids.active, studentNo: "1", firstName: "Ali", lastName: "Örnek" } });
  await prisma.student.create({ data: { ownerId: ids.active, studentNo: "2", firstName: "Dış", lastName: "Örnek", external: true } });
  const now = new Date();
  await prisma.exam.create({ data: { ownerId: ids.active, name: "Deneme 1", type: "TYT", sections: "[]", date: now, createdAt: now } });
  await prisma.exam.create({ data: { ownerId: ids.active, name: "Eski deneme", type: "TYT", sections: "[]", date: now, createdAt: new Date(now.getTime() - 40 * 86_400_000) } });
}, 30_000);

afterAll(async () => {
  await database.handle?.cleanup();
});

describe("platformUsage", () => {
  it("oturum açılan birimde son girişi saatte bir yazar ve kullanımı sayar", async () => {
    const secret = new TextEncoder().encode(process.env.AUTH_SECRET || "dev-secret");
    cookie.value = await new SignJWT({ sv: 0, institutionId: ids.active }).setProtectedHeader({ alg: "HS256" }).setSubject(ids.owner).sign(secret);
    expect((await getSession())?.ownerId).toBe(ids.active);
    const first = (await prisma.institutionMembership.findFirstOrThrow({ where: { userId: ids.owner } })).lastSeenAt;
    expect(first).toBeInstanceOf(Date);
    await getSession();
    expect((await prisma.institutionMembership.findFirstOrThrow({ where: { userId: ids.owner } })).lastSeenAt).toEqual(first);

    const [active, idle] = await platformUsage();
    expect(active).toMatchObject({ id: ids.active, students: 1, accounts: 1, activePeople: 1, recent: { exams: 1, homework: 0 } });
    expect(active.lastSeenAt).toEqual(first);
    expect(idle).toMatchObject({ id: ids.idle, accounts: 0, lastSeenAt: null, recent: { exams: 0 } });
  });
});
