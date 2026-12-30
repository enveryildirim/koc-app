import { prisma } from "@/shared/db";
import { ymd } from "@/shared/date";
import { fillActivity, historyStart, setupSample } from "./video-fixtures/generate";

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
  const id = process.argv[2];
  if (!id) throw new Error("Yeni açılan deneme kurumunun kimliği gerekli.");

  const institution = await prisma.institution.findUnique({ where: { id }, select: { academicYears: { take: 1, select: { id: true } } } });
  if (!institution || institution.academicYears.length) throw new Error("Boş deneme kurumu test veritabanında bulunamadı.");

  await prisma.sampleInstitution.create({ data: { institutionId: id } });
  const today = ymd();
  await setupSample(id, today);
  await fillActivity(id, historyStart(today), today);
  await prisma.sampleInstitution.update({ where: { institutionId: id }, data: { refreshedAt: new Date() } });
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
