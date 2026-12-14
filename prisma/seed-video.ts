import { prisma } from "@/shared/db";
import { ymd } from "@/shared/date";
import { fillActivity, historyStart, setupSample } from "./video-fixtures/generate";

async function main() {
  if (process.env.NODE_ENV === "production" || !process.env.DATABASE_URL?.startsWith("file:")) {
    throw new Error("Video verisi için yerel test veritabanını kullanın.");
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
