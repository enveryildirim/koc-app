/**
 * "Nasıl yapılır" videoları için tür birimi verisi: video/capture/howto.mjs yeni açtığı boş birime çağırır.
 * Kullanım: DATABASE_URL=postgresql://… node --import tsx prisma/seed-video-tur.ts <INTERNAL_COURSES|OPEN_HIGH_SCHOOL|MIDDLE_SCHOOL|HIGH_SCHOOL> <birim id>
 * Demo seed'in (prisma/seed.ts) birim verisini kullanır; bütün adlar kurgusaldır.
 */
import { PrismaClient } from "@prisma/client";
import { backfillCatalog } from "./catalog-backfill";
import { FIRST, LAST, phone, seedDahili, seedLise, type SeedClass } from "./seed-kurum";
import { prepareYear, seedAcikLise, seedAcikLisePaket, seedDahiliPaket, seedLisePaket, seedOrtaokul, seedOrtaokulPaket } from "./seed-paketler";

const prisma = new PrismaClient();

/** Dahili seed'i öğrencilerini lise sınıflarından kopyalar; video biriminde lise olmadığından aynı biçimde uydurulur. */
function liseClasses(): SeedClass[] {
  const used = new Set<string>();
  let no = 2001;
  return [["9-A", 11], ["9-B", 10], ["10-A", 8], ["11-A", 8]].map(([name, size]) => ({
    id: String(name),
    name: String(name),
    students: Array.from({ length: Number(size) }, () => {
      let firstName = "", lastName = "";
      do {
        firstName = FIRST[Math.floor(Math.random() * FIRST.length)];
        lastName = LAST[Math.floor(Math.random() * LAST.length)];
      } while (used.has(`${firstName} ${lastName}`));
      used.add(`${firstName} ${lastName}`);
      const parent = FIRST[Math.floor(Math.random() * FIRST.length)];
      return { id: "", studentNo: String(no++), firstName, lastName, phone: phone(), parentName: `${parent} ${lastName}`, parentPhone: phone() };
    }),
  }));
}

function isLocalPostgres(url: string | undefined): boolean {
  if (!url || (!url.startsWith("postgresql://") && !url.startsWith("postgres://"))) return false;
  try {
    return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

async function main() {
  if (process.env.NODE_ENV === "production" || !isLocalPostgres(process.env.DATABASE_URL)) {
    throw new Error("Video verisi için yerel PostgreSQL test veritabanını kullanın.");
  }
  const [type, id] = process.argv.slice(2);
  const unit = id ? await prisma.institution.findUnique({ where: { id }, select: { type: true } }) : null;
  if (!unit || unit.type !== type || (await prisma.classroom.count({ where: { ownerId: id } }))) throw new Error("Boş video birimi bulunamadı (tür ve kimlik).");

  if (type === "INTERNAL_COURSES") {
    await seedDahili(prisma, id, liseClasses());
    const year = await prepareYear(prisma, id, ["1. devre", "2. devre"]);
    await backfillCatalog(prisma, id, { apply: true });
    await seedDahiliPaket(prisma, id, year);
  } else if (type === "OPEN_HIGH_SCHOOL") {
    await seedAcikLise(prisma, id);
    const year = await prepareYear(prisma, id, ["1. dönem", "2. dönem"]);
    await backfillCatalog(prisma, id, { apply: true });
    await seedAcikLisePaket(prisma, id, year);
  } else if (type === "MIDDLE_SCHOOL") {
    await seedOrtaokul(prisma, id);
    const year = await prepareYear(prisma, id, ["1. dönem", "2. dönem"]);
    await backfillCatalog(prisma, id, { apply: true });
    await seedOrtaokulPaket(prisma, id, year);
  } else if (type === "HIGH_SCHOOL") {
    await seedLise(prisma, id);
    const year = await prepareYear(prisma, id, ["1. dönem", "2. dönem"]);
    await backfillCatalog(prisma, id, { apply: true });
    await seedLisePaket(prisma, id, year);
  } else {
    throw new Error(`Bu tür için video verisi yok: ${type}`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
