// SQLite -> PostgreSQL veri taşıma betiği (Node 22+ yerleşik `node:sqlite`, salt okunur kaynak).
// Kullanım:
//   node scripts/migrate-sqlite-to-pg.mjs --source prisma/dev.db [--target postgresql://...] [--verify-only] [--truncate]
// --target verilmezse DATABASE_URL ortam değişkeni kullanılır.
import { DatabaseSync } from "node:sqlite";
import { Prisma, PrismaClient } from "@prisma/client";

function parseArgs(argv) {
  const opts = { source: "", target: process.env.DATABASE_URL ?? "", verifyOnly: false, truncate: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--source" && argv[i + 1]) opts.source = argv[++i];
    else if (arg === "--target" && argv[i + 1]) opts.target = argv[++i];
    else if (arg === "--verify-only") opts.verifyOnly = true;
    else if (arg === "--truncate") opts.truncate = true;
    else throw new Error(`Bilinmeyen argüman: ${arg}`);
  }
  if (!opts.source) throw new Error("--source <sqlite.db yolu> gerekli.");
  if (!opts.target || (!opts.target.startsWith("postgresql://") && !opts.target.startsWith("postgres://"))) {
    throw new Error("--target ya da DATABASE_URL bir PostgreSQL adresi olmalı.");
  }
  return opts;
}

function toDelegateName(modelName) {
  return modelName.charAt(0).toLowerCase() + modelName.slice(1);
}

/** Prisma DMMF üzerinden modelleri FK bağımlılık sırasına (parent -> child) dizer; döngü varsa hata fırlatır. */
function sortModelsByDependency(models) {
  const byName = new Map(models.map((m) => [m.name, m]));
  const state = new Map(); // 0/undefined: unvisited, 1: visiting, 2: visited
  const ordered = [];

  function visit(model) {
    const s = state.get(model.name) ?? 0;
    if (s === 2) return;
    if (s === 1) throw new Error(`Döngüsel yabancı anahtar algılandı: ${model.name}`);
    state.set(model.name, 1);
    for (const field of model.fields) {
      if (field.kind === "object" && Array.isArray(field.relationFromFields) && field.relationFromFields.length > 0) {
        if (field.type === model.name) continue; // self-relation
        const target = byName.get(field.type);
        if (target) visit(target);
      }
    }
    state.set(model.name, 2);
    ordered.push(model);
  }

  for (const model of models) visit(model);
  return ordered;
}

function convertValue(value, field) {
  if (value === null || value === undefined) return null;
  switch (field.type) {
    case "DateTime": {
      if (value instanceof Date) return value;
      if (typeof value === "number") return new Date(value);
      if (typeof value === "bigint") return new Date(Number(value));
      if (typeof value === "string") {
        // Eski SQLite migration'larındaki "YYYY-MM-DD HH:MM:SS" metinlerini UTC ISO'ya çevir
        const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(value)
          ? `${value.replace(" ", "T")}Z`
          : value;
        const parsed = new Date(iso);
        if (Number.isNaN(parsed.getTime())) throw new Error(`Geçersiz DateTime (${field.name}): ${value}`);
        return parsed;
      }
      throw new Error(`Beklenmeyen DateTime türü (${field.name}): ${typeof value}`);
    }
    case "Boolean":
      return Boolean(value);
    case "Bytes":
      return value instanceof Uint8Array ? Buffer.from(value) : Buffer.from(value);
    case "Int":
      return typeof value === "bigint" ? Number(value) : value;
    default:
      return value;
  }
}

function hasTable(sqlite, tableName) {
  const row = sqlite.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`).get(tableName);
  return Boolean(row);
}

function quoteIdent(ident) {
  return `"${ident.replace(/"/g, "\"\"")}"`;
}

async function copyAll(sqlite, prisma, models, { truncate }) {
  // Önce hedefin boş olduğunu doğrula (ya da --truncate ile temizle)
  const nonEmpty = [];
  for (const model of models) {
    const delegate = toDelegateName(model.name);
    const count = await prisma[delegate].count();
    if (count > 0) nonEmpty.push(`${model.name}(${count})`);
  }
  if (nonEmpty.length > 0) {
    if (!truncate) {
      throw new Error(
        `Hedef PostgreSQL boş değil (${nonEmpty.slice(0, 5).join(", ")}${nonEmpty.length > 5 ? "…" : ""}). ` +
        `Üzerine yazmak için --truncate verin.`,
      );
    }
    const tables = [...models].reverse().map((m) => quoteIdent(m.dbName || m.name)).join(", ");
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables} CASCADE`);
    console.log(`Hedef tablolar temizlendi (${models.length} tablo).`);
  }

  for (const model of models) {
    const tableName = model.dbName || model.name;
    if (!hasTable(sqlite, tableName)) {
      console.log(`- ${model.name}: kaynakta tablo yok (atlandı)`);
      continue;
    }
    const scalarFields = model.fields.filter((f) => f.kind === "scalar" || f.kind === "enum");
    const hasBytes = scalarFields.some((f) => f.type === "Bytes");
    const batchSize = hasBytes ? 50 : 500;
    const rows = sqlite.prepare(`SELECT * FROM ${quoteIdent(tableName)}`).all();
    if (rows.length === 0) continue;

    const delegate = toDelegateName(model.name);
    let inserted = 0;
    for (let i = 0; i < rows.length; i += batchSize) {
      const slice = rows.slice(i, i + batchSize);
      const batch = slice.map((row) => {
        const record = {};
        for (const field of scalarFields) {
          const col = field.dbName || field.name;
          if (!(col in row)) {
            if (field.hasDefaultValue || !field.isRequired) continue;
            throw new Error(`Kaynakta eksik zorunlu sütun: ${tableName}.${col}`);
          }
          record[field.name] = convertValue(row[col], field);
        }
        return record;
      });
      await prisma[delegate].createMany({ data: batch });
      inserted += batch.length;
    }
    console.log(`+ ${model.name}: ${inserted} satır aktarıldı`);
  }
}

async function verifyAll(sqlite, prisma, models) {
  let mismatches = 0;
  let totalSource = 0;
  let totalTarget = 0;
  const rowsReport = [];

  for (const model of models) {
    const tableName = model.dbName || model.name;
    const srcCount = hasTable(sqlite, tableName)
      ? Number(sqlite.prepare(`SELECT COUNT(*) AS n FROM ${quoteIdent(tableName)}`).get().n)
      : 0;
    const delegate = toDelegateName(model.name);
    const dstCount = await prisma[delegate].count();
    totalSource += srcCount;
    totalTarget += dstCount;
    const ok = srcCount === dstCount;
    if (!ok) mismatches++;
    if (!ok || srcCount > 0 || dstCount > 0) {
      rowsReport.push({ model: model.name, sqlite: srcCount, postgres: dstCount, ok: ok ? "OK" : "UYUMSUZ" });
    }
  }

  console.log("\n=== Satır Sayısı Doğrulaması ===");
  for (const r of rowsReport) {
    console.log(`${r.ok.padEnd(8)} ${r.model.padEnd(28)} sqlite=${String(r.sqlite).padStart(7)}  pg=${String(r.postgres).padStart(7)}`);
  }
  console.log(`Toplam (${models.length} tablo): sqlite=${totalSource}, pg=${totalTarget}`);

  // ExamQuestionImage toplam bayt doğrulaması
  if (hasTable(sqlite, "ExamQuestionImage")) {
    const srcBytes = Number(sqlite.prepare(`SELECT COALESCE(SUM(LENGTH("data")), 0) AS b FROM "ExamQuestionImage"`).get().b);
    const [{ b: dstBytesRaw }] = await prisma.$queryRawUnsafe(`SELECT COALESCE(SUM(octet_length("data")), 0)::bigint AS b FROM "ExamQuestionImage"`);
    const dstBytes = Number(dstBytesRaw);
    const bytesOk = srcBytes === dstBytes;
    if (!bytesOk) mismatches++;
    console.log(`${bytesOk ? "OK      " : "UYUMSUZ "} ExamQuestionImage bayt toplamı: sqlite=${srcBytes}  pg=${dstBytes}`);
  }

  // Kritik Türkçe karakter ve token alanları örnekleme kontrolü
  if (hasTable(sqlite, "Student")) {
    const srcHasToken = Number(sqlite.prepare(`SELECT COUNT(*) AS n FROM "Student" WHERE "parentTokenHash" IS NOT NULL`).get().n);
    const dstHasToken = await prisma.student.count({ where: { parentTokenHash: { not: null } } });
    if (srcHasToken !== dstHasToken) {
      mismatches++;
      console.log(`UYUMSUZ  Student.parentTokenHash dolu sayısı: sqlite=${srcHasToken}  pg=${dstHasToken}`);
    } else {
      console.log(`OK       Student.parentTokenHash dolu sayısı: ${dstHasToken}`);
    }
  }
  if (hasTable(sqlite, "AccessLink")) {
    const srcLinks = Number(sqlite.prepare(`SELECT COUNT(*) AS n FROM "AccessLink" WHERE "tokenSealed" <> ''`).get().n);
    const dstLinks = await prisma.accessLink.count({ where: { tokenSealed: { not: "" } } });
    if (srcLinks !== dstLinks) {
      mismatches++;
      console.log(`UYUMSUZ  AccessLink.tokenSealed dolu sayısı: sqlite=${srcLinks}  pg=${dstLinks}`);
    } else {
      console.log(`OK       AccessLink.tokenSealed dolu sayısı: ${dstLinks}`);
    }
  }
  if (hasTable(sqlite, "StudentAolLogin")) {
    const srcLogins = Number(sqlite.prepare(`SELECT COUNT(*) AS n FROM "StudentAolLogin" WHERE "passwordSealed" <> ''`).get().n);
    const dstLogins = await prisma.studentAolLogin.count({ where: { passwordSealed: { not: "" } } });
    if (srcLogins !== dstLogins) {
      mismatches++;
      console.log(`UYUMSUZ  StudentAolLogin.passwordSealed dolu sayısı: sqlite=${srcLogins}  pg=${dstLogins}`);
    } else {
      console.log(`OK       StudentAolLogin.passwordSealed dolu sayısı: ${dstLogins}`);
    }
  }

  if (mismatches > 0) {
    console.error(`\nDoğrulama BAŞARISIZ: ${mismatches} uyuşmazlık bulundu.`);
    process.exitCode = 1;
  } else {
    console.log("\nDoğrulama BAŞARILI: tüm tablolar ve kritik alanlar birebir eşleşiyor.");
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const models = sortModelsByDependency(Prisma.dmmf.datamodel.models);
  console.log(`Kaynak: ${opts.source}`);
  console.log(`Model sayısı (FK sırasıyla): ${models.length}`);

  const sqlite = new DatabaseSync(opts.source, { readOnly: true });
  const prisma = new PrismaClient({ datasourceUrl: opts.target });
  try {
    if (!opts.verifyOnly) {
      await copyAll(sqlite, prisma, models, { truncate: opts.truncate });
    }
    await verifyAll(sqlite, prisma, models);
  } finally {
    await prisma.$disconnect();
    sqlite.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
