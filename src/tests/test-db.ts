import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { PrismaClient } from "@prisma/client";

const DEFAULT_TEST_URL = "postgresql://derstakip:derstakip@localhost:5432/derstakip_test";

export type TestDatabase = {
  schema: string;
  url: string;
  prisma: PrismaClient;
  migrate: () => Promise<void>;
  cleanup: () => Promise<void>;
};

function withSchema(baseUrl: string, schema: string): string {
  const parsed = new URL(baseUrl);
  parsed.searchParams.set("schema", schema);
  return parsed.toString();
}

export function createTestDatabase(prefix: string): TestDatabase {
  const baseUrl = process.env.TEST_DATABASE_URL || DEFAULT_TEST_URL;
  const safePrefix = prefix.toLowerCase().replace(/[^a-z0-9_]/g, "_");
  const schema = `test_${safePrefix}_${randomUUID().replace(/-/g, "").slice(0, 8)}`;
  const url = withSchema(baseUrl, schema);
  const prisma = new PrismaClient({ datasourceUrl: url });

  return {
    schema,
    url,
    prisma,
    async migrate() {
      const admin = new PrismaClient({ datasourceUrl: baseUrl });
      try {
        await admin.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
      } finally {
        await admin.$disconnect();
      }
      const cli = createRequire(import.meta.url).resolve("prisma/build/index.js");
      const schemaPath = fileURLToPath(new URL("../../prisma/schema.prisma", import.meta.url));
      await promisify(execFile)(process.execPath, [cli, "migrate", "deploy", "--schema", schemaPath], {
        env: { ...process.env, DATABASE_URL: url, CHECKPOINT_DISABLE: "1" },
      });
    },
    async cleanup() {
      await prisma.$disconnect();
      const admin = new PrismaClient({ datasourceUrl: baseUrl });
      try {
        await admin.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      } finally {
        await admin.$disconnect();
      }
    },
  };
}
