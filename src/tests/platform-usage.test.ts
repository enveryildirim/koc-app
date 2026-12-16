import { execFile } from "node:child_process";
import { rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { SignJWT } from "jose";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getSession } from "@/modules/identity/server";
import { platformUsage } from "@/modules/reporting/server";
import { prisma } from "@/shared/db";

/** Yönetim > Kullanım: birim başına son giriş ve son 30 günün kayıt sayıları. */

const database = vi.hoisted(() => ({ directory: "", url: "" }));
const cookie = vi.hoisted(() => ({ value: "" }));

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...await original<typeof import("react")>(), cache: <T,>(fn: T) => fn }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (cookie.value ? { value: cookie.value } : undefined), set: () => {}, delete: () => {} }) }));
vi.mock("@/shared/db", async () => {
  const { PrismaClient } = await import("@prisma/client");
  const { mkdtemp, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  database.directory = await mkdtemp(join(tmpdir(), "derstakip-usage-"));
  const path = join(database.directory, "usage.db");
  await writeFile(path, "");
  database.url = `file:${path}`;
  return { prisma: new PrismaClient({ datasourceUrl: database.url }) };
});

const ids = { active: "", idle: "", owner: "" };

beforeAll(async () => {
  const cli = createRequire(import.meta.url).resolve("prisma/build/index.js");
  const schema = fileURLToPath(new URL("../../prisma/schema.prisma", import.meta.url));
  await promisify(execFile)(process.execPath, [cli, "migrate", "deploy", "--schema", schema], {
    env: { ...process.env, DATABASE_URL: database.url, CHECKPOINT_DISABLE: "1" },
  });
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
});

afterAll(async () => {
  await prisma.$disconnect();
  await rm(database.directory, { recursive: true, force: true });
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
