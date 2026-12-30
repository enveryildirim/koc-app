/**
 * Ders kataloğu ve düzey listesini kurumların mevcut verisinden doldurur ve kayıtları kataloğa bağlar (prisma/catalog-backfill.ts).
 * Tekrar çalıştırılabilir.
 *
 *   npx tsx scripts/catalog-backfill.ts            → yalnızca rapor (hiçbir şey yazmaz)
 *   npx tsx scripts/catalog-backfill.ts --apply    → yazar
 *   DATABASE_URL=postgresql://derstakip:derstakip@localhost:5432/derstakip_test npx tsx scripts/catalog-backfill.ts
 */
import { PrismaClient } from "@prisma/client";
import { backfillCatalog, catalogOwners } from "../prisma/catalog-backfill";

const prisma = new PrismaClient();
const apply = process.argv.includes("--apply");

async function main() {
  for (const ownerId of await catalogOwners(prisma)) {
    const inst = await prisma.institution.findUnique({ where: { id: ownerId }, select: { name: true } });
    console.log(`\n=== Kurum ${inst?.name ?? ownerId}`);
    await backfillCatalog(prisma, ownerId, { apply, log: console.log });
  }
  if (!apply) console.log("\n(Yalnızca rapor. Yazmak için: --apply)");
}

main().finally(() => prisma.$disconnect());
