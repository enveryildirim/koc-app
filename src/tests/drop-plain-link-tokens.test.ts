import { execFile } from "node:child_process";
import { cp, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/** Eski düz metin anahtar sütunlarının kaldırılması: taşınmamış anahtar varken durur, yokken veriyi korur. */
const MIGRATION = "20270103100000_drop_plain_link_tokens";
const root = fileURLToPath(new URL("../..", import.meta.url));
const cli = createRequire(import.meta.url).resolve("prisma/build/index.js");
let directory = "";
let url = "";
let db: PrismaClient;

const run = async (args: string[]) => {
  try {
    await promisify(execFile)(process.execPath, args, { env: { ...process.env, DATABASE_URL: url, CHECKPOINT_DISABLE: "1" } });
    return { code: 0, output: "" };
  } catch (error) {
    const { code, stdout, stderr } = error as { code: number; stdout: string; stderr: string };
    return { code, output: stdout + stderr };
  }
};
const prismaCli = (...args: string[]) => run([cli, "migrate", ...args, "--schema", join(directory, "prisma/schema.prisma")]);
const check = () => run([join(root, "scripts/check-plain-link-tokens.mjs")]);

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "derstakip-anahtar-"));
  url = `file:${join(directory, "eski.db")}`;
  await writeFile(join(directory, "eski.db"), "");
  const names = await readdir(join(root, "prisma/migrations"));
  await cp(join(root, "prisma/schema.prisma"), join(directory, "prisma/schema.prisma"));
  for (const name of names.filter((n) => n < MIGRATION || n === "migration_lock.toml")) {
    await cp(join(root, "prisma/migrations", name), join(directory, "prisma/migrations", name), { recursive: true });
  }
  expect(await check()).toEqual({ code: 0, output: "" }); // boş veritabanı
  expect(await prismaCli("deploy")).toMatchObject({ code: 0 });
  await cp(join(root, "prisma/migrations", MIGRATION), join(directory, "prisma/migrations", MIGRATION), { recursive: true });
  db = new PrismaClient({ datasourceUrl: url });
  for (const sql of [
    `INSERT INTO "InstitutionGroup" ("id", "name") VALUES ('g', 'Örnek Kurum')`,
    `INSERT INTO "Institution" ("id", "name", "type", "groupId") VALUES ('k', 'Örnek Lise', 'HIGH_SCHOOL', 'g')`,
    `INSERT INTO "Student" ("id", "ownerId", "studentNo", "firstName", "lastName", "parentToken") VALUES ('s', 'k', '1', 'Ali', 'Örnek', 'eski-anahtar')`,
  ]) await db.$executeRawUnsafe(sql);
}, 60_000);

afterAll(async () => {
  await db?.$disconnect();
  await rm(directory, { recursive: true, force: true });
});

describe("düz metin anahtar sütunlarının kaldırılması", () => {
  it("taşınmamış anahtar varken denetim ve migration durur, veri değişmez", async () => {
    const checked = await check();
    expect(checked.code).toBe(1);
    expect(checked.output).toContain("- Student.parentToken: 1");
    expect(checked.output).not.toContain("eski-anahtar");
    const deployed = await prismaCli("deploy");
    expect(deployed.code).not.toBe(0);
    expect(deployed.output).toContain("tasinmamis_duz_metin_anahtar_var");
    expect(await db.$queryRawUnsafe(`SELECT "parentToken" FROM "Student"`)).toEqual([{ parentToken: "eski-anahtar" }]);
  }, 30_000);

  it("taşındıktan sonra sütunlar kalkar, kayıtlar kalır", async () => {
    await db.$executeRawUnsafe(`UPDATE "Student" SET "parentToken" = NULL, "parentTokenHash" = 'ozet', "parentTokenSealed" = 'kopya'`);
    expect(await check()).toEqual({ code: 0, output: "" });
    expect(await prismaCli("resolve", "--rolled-back", MIGRATION)).toMatchObject({ code: 0 });
    expect(await prismaCli("deploy")).toMatchObject({ code: 0 });
    expect(await db.student.findMany()).toMatchObject([{ id: "s", firstName: "Ali", parentTokenHash: "ozet", parentTokenSealed: "kopya" }]);
    for (const [table, column] of [["AccessLink", "token"], ["Student", "parentToken"], ["Exam", "solutionToken"], ["ExamResult", "solutionToken"]]) {
      const columns = await db.$queryRawUnsafe<{ name: string }[]>(`SELECT name FROM pragma_table_info('${table}')`);
      expect(columns.map((c) => c.name)).not.toContain(column);
    }
    expect(await check()).toEqual({ code: 0, output: "" });
  }, 30_000);
});
