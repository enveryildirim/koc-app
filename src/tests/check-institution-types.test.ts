import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/** Açılış denetimi (docker-entrypoint.sh): kurumu ya da türü olmayan birim varken migration başlamaz. */
const script = fileURLToPath(new URL("../../scripts/check-institution-types.mjs", import.meta.url));
let directory = "";

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "derstakip-tur-denetimi-"));
});

afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
});

/** Verilen SQL ile yeni bir veritabanı kurar ve denetimi çalıştırır. */
async function check(name: string, sql: string[]) {
  const url = `file:${join(directory, `${name}.db`)}`;
  const db = new PrismaClient({ datasourceUrl: url });
  for (const statement of sql) await db.$executeRawUnsafe(statement);
  await db.$disconnect();
  try {
    await promisify(execFile)(process.execPath, [script], { env: { ...process.env, DATABASE_URL: url } });
    return { code: 0, stderr: "" };
  } catch (error) {
    const { code, stderr } = error as { code: number; stderr: string };
    return { code, stderr };
  }
}

const AFTER_STAGE_1 = `CREATE TABLE "Institution" ("id" TEXT PRIMARY KEY, "name" TEXT NOT NULL, "groupId" TEXT, "type" TEXT)`;

describe("açılışta birim türü denetimi", () => {
  it("boş veritabanında ve bütün birimlerin kurumu ve türü varken geçer", async () => {
    expect(await check("bos", [])).toEqual({ code: 0, stderr: "" });
    expect(await check("tamam", [AFTER_STAGE_1, `INSERT INTO "Institution" VALUES ('a', 'Örnek Lise', 'g', 'HIGH_SCHOOL')`]))
      .toEqual({ code: 0, stderr: "" });
  });

  it("kurumu, türü olmayan ya da bilinmeyen türdeki birimleri adıyla yazar ve durur", async () => {
    const result = await check("eksik", [
      AFTER_STAGE_1,
      `INSERT INTO "Institution" VALUES ('a', 'Örnek Lise', 'g', 'HIGH_SCHOOL'), ('b', 'Eski Kayıt', NULL, NULL), ('c', 'Yanlış Tür', 'g', 'GENERAL')`,
    ]);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("- Eski Kayıt (b)");
    expect(result.stderr).toContain("- Yanlış Tür (c)");
    expect(result.stderr).not.toContain("Örnek Lise");
  });

  it("kurum türlerinden önceki veritabanında birim varsa durur", async () => {
    const result = await check("eski", [`CREATE TABLE "Institution" ("id" TEXT PRIMARY KEY, "name" TEXT NOT NULL)`, `INSERT INTO "Institution" VALUES ('a', 'Eski Kurum')`]);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("v0.4.x");
  });
});
