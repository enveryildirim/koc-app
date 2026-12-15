import { execFile } from "node:child_process";
import { rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { copySourceUnits } from "@/modules/identity/server";
import { GET as studentsGet, POST as studentsPost } from "@/app/api/org/students/copy/route";
import { GET as teachersGet, POST as teachersPost } from "@/app/api/org/teachers/copy/route";
import { prisma } from "@/shared/db";

/** "Başka birimden ekle": aynı kurumun, yöneticisi olunan başka biriminden öğrenci ve personel kopyalama (kurum türleri, Aşama 2). */

const database = vi.hoisted(() => ({ directory: "", url: "" }));
/** Oturum: `user` hesabıyla `active` birimde `role` rolü. */
const session = vi.hoisted(() => ({ user: "", active: "", role: "OWNER" }));

vi.mock("server-only", () => ({}));
vi.mock("@/shared/db", async () => {
  const { PrismaClient } = await import("@prisma/client");
  const { mkdtemp, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  database.directory = await mkdtemp(join(tmpdir(), "derstakip-copy-"));
  const path = join(database.directory, "copy.db");
  await writeFile(path, "");
  database.url = `file:${path}`;
  return { prisma: new PrismaClient({ datasourceUrl: database.url }) };
});
vi.mock("@/modules/identity/internal/session", async (original) => ({
  ...await original<typeof import("@/modules/identity/internal/session")>(),
  getSession: async () => ({
    account: { id: session.user, name: "Yönetici", email: "yonetici@example.test" },
    ownerId: session.active,
    staff: null,
    active: { id: session.active, name: "", role: session.role },
    institutions: [],
    admin: false,
  }),
}));

const ids = { owner: "", other: "", lise: "", dahili: "", aol: "", yalniz: "", sinif: "", yabanciSinif: "" };

beforeAll(async () => {
  const cli = createRequire(import.meta.url).resolve("prisma/build/index.js");
  const schema = fileURLToPath(new URL("../../prisma/schema.prisma", import.meta.url));
  await promisify(execFile)(process.execPath, [cli, "migrate", "deploy", "--schema", schema], {
    env: { ...process.env, DATABASE_URL: database.url, CHECKPOINT_DISABLE: "1" },
  });
  const user = (name: string) => prisma.user.create({ data: { name, email: `${name}@example.test`, passwordHash: "-" } });
  ids.owner = (await user("yonetici")).id;
  ids.other = (await user("baska")).id;
  const group = await prisma.institutionGroup.create({ data: { name: "Örnek Kurum" } });
  const otherGroup = await prisma.institutionGroup.create({ data: { name: "Başka Kurum" } });
  const unit = (name: string, type: string, groupId: string) =>
    prisma.institution.create({ data: { name, type, groupId } }).then((i) => i.id);
  ids.lise = await unit("Örnek Lise", "HIGH_SCHOOL", group.id);
  ids.dahili = await unit("Örnek Dahili", "INTERNAL_COURSES", group.id);
  ids.aol = await unit("Örnek AÖL", "OPEN_HIGH_SCHOOL", group.id);
  ids.yalniz = await unit("Başka Kurumun Lisesi", "HIGH_SCHOOL", otherGroup.id);
  // Yönetici Lise, Dahili ve başka kurumun birimi Lisede OWNER; AÖL'de yalnız başka hesap OWNER
  for (const institutionId of [ids.lise, ids.dahili, ids.yalniz]) {
    await prisma.institutionMembership.create({ data: { userId: ids.owner, institutionId, role: "OWNER" } });
  }
  await prisma.institutionMembership.create({ data: { userId: ids.other, institutionId: ids.aol, role: "OWNER" } });

  const student = (ownerId: string, studentNo: string, firstName: string, extra: object = {}) =>
    prisma.student.create({ data: { ownerId, studentNo, firstName, lastName: "Örnek", ...extra } });
  ids.yabanciSinif = (await prisma.classroom.create({ data: { ownerId: ids.lise, name: "9-A" } })).id;
  await student(ids.lise, "101", "Ali", { classroomId: ids.yabanciSinif, parentName: "Veli Örnek", parentPhone: "05550000000" });
  await student(ids.lise, "102", "Ayşe");
  await student(ids.lise, "103", "Dış", { external: true });
  await student(ids.dahili, "102", "Başka Ayşe");
  ids.sinif = (await prisma.classroom.create({ data: { ownerId: ids.dahili, name: "Hazırlık" } })).id;
  await student(ids.aol, "201", "Gizli");

  await prisma.teacher.create({ data: { ownerId: ids.lise, name: "Hasan Örnek", branch: "Matematik", role: "TEACHER" } });
  await prisma.teacher.create({ data: { ownerId: ids.lise, name: "Fatma Örnek", branch: "", role: "MENTOR" } });
  await prisma.teacher.create({ data: { ownerId: ids.lise, name: "Eski Örnek", branch: "", role: "TEACHER", archivedAt: new Date() } });
  await prisma.teacher.create({ data: { ownerId: ids.dahili, name: "hasan örnek", branch: "Fıkıh", role: "TEACHER" } });
}, 20_000);

afterAll(async () => {
  await prisma.$disconnect();
  await rm(database.directory, { recursive: true, force: true });
});

beforeEach(() => {
  Object.assign(session, { user: ids.owner, active: ids.dahili, role: "OWNER" });
});

const get = (handler: typeof studentsGet, from: string) =>
  handler(new Request(`http://test/api?from=${encodeURIComponent(from)}`), undefined as never);
const post = (handler: typeof studentsPost, body: object) =>
  handler(new Request("http://test/api", { method: "POST", body: JSON.stringify(body) }), undefined as never);

describe("copySourceUnits", () => {
  it("aynı kurumda yöneticisi olunan diğer birimleri verir", async () => {
    expect((await copySourceUnits(ids.dahili)).map((u) => u.name)).toEqual(["Örnek Lise"]);
  });

  it("kurumunda yöneticisi olunan başka birim yoksa boştur", async () => {
    session.active = ids.yalniz;
    expect(await copySourceUnits(ids.yalniz)).toEqual([]);
  });
});

describe("öğrenci kopyalama", () => {
  it("listede kurum dışı öğrenci yok; aynı numara bu birimde varsa işaretli", async () => {
    const res = await get(studentsGet, ids.lise);
    expect(res.status).toBe(200);
    const { students } = await res.json();
    expect(students.map((s: { studentNo: string; exists: boolean; className: string }) => [s.studentNo, s.exists, s.className])).toEqual([
      ["101", false, "9-A"],
      ["102", true, ""],
    ]);
  });

  it("yöneticisi olunmayan ya da başka kurumdaki birimden liste alınamaz", async () => {
    expect((await get(studentsGet, ids.aol)).status).toBe(403);
    expect((await get(studentsGet, ids.yalniz)).status).toBe(403);
  });

  it("etüt mesulü kopyalayamaz", async () => {
    session.role = "MENTOR";
    expect((await get(studentsGet, ids.lise)).status).toBe(403);
  });

  it("seçilenleri bilgileriyle kopyalar, aynı numarayı atlar, sınıfa yerleştirir", async () => {
    const source = await prisma.student.findMany({ where: { ownerId: ids.lise }, orderBy: { studentNo: "asc" } });
    const res = await post(studentsPost, { from: ids.lise, studentIds: source.map((s) => s.id), classroomId: ids.sinif });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ created: 1, skipped: ["Ayşe Örnek (102)"] });
    const copy = await prisma.student.findUniqueOrThrow({ where: { id: body.ids[0] } });
    expect(copy).toMatchObject({ ownerId: ids.dahili, studentNo: "101", firstName: "Ali", parentName: "Veli Örnek", classroomId: ids.sinif });
    // Kaynak kayıt yerinde, kurum dışı öğrenci kopyalanmadı
    expect(await prisma.student.count({ where: { ownerId: ids.lise } })).toBe(3);
    expect(await prisma.student.count({ where: { ownerId: ids.dahili, studentNo: "103" } })).toBe(0);
  });

  it("kaynak birimin sınıfı hedef sınıf olarak verilemez", async () => {
    const ayse = await prisma.student.findFirstOrThrow({ where: { ownerId: ids.lise, studentNo: "102" } });
    await prisma.student.deleteMany({ where: { ownerId: ids.dahili, studentNo: "102" } });
    const res = await post(studentsPost, { from: ids.lise, studentIds: [ayse.id], classroomId: ids.yabanciSinif });
    expect(res.status).toBe(400);
  });

  it("başka birimin öğrenci kimliği kaynak birimden gelmiyorsa kopyalanmaz", async () => {
    const gizli = await prisma.student.findFirstOrThrow({ where: { ownerId: ids.aol } });
    const res = await post(studentsPost, { from: ids.lise, studentIds: [gizli.id] });
    expect(await res.json()).toMatchObject({ created: 0, ids: [], skipped: [] });
  });
});

describe("personel kopyalama", () => {
  it("arşivdekiler listelenmez; aynı ad (büyük-küçük harf farkıyla) bu birimde varsa işaretli", async () => {
    const { people } = await (await get(teachersGet, ids.lise)).json();
    expect(people.map((p: { name: string; exists: boolean; role: string }) => [p.name, p.role, p.exists])).toEqual([
      ["Fatma Örnek", "MENTOR", false],
      ["Hasan Örnek", "TEACHER", true],
    ]);
  });

  it("ad, branş ve rolü kopyalar; aynı adı atlar", async () => {
    const source = await prisma.teacher.findMany({ where: { ownerId: ids.lise } });
    const res = await post(teachersPost, { from: ids.lise, teacherIds: source.map((t) => t.id) });
    const body = await res.json();
    expect(body).toMatchObject({ created: 1, skipped: ["Hasan Örnek"] });
    expect(await prisma.teacher.findUniqueOrThrow({ where: { id: body.ids[0] } })).toMatchObject({ ownerId: ids.dahili, name: "Fatma Örnek", role: "MENTOR" });
  });

  it("yöneticisi olunmayan birimden kopyalanamaz", async () => {
    expect((await post(teachersPost, { from: ids.aol, teacherIds: ["x"] })).status).toBe(403);
  });
});
