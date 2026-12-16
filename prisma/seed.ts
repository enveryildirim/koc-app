import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { seedDahili, seedLise } from "./seed-kurum";
import { prepareYear, seedAcikLise, seedAcikLisePaket, seedDahiliPaket, seedLisePaket, seedOrtaokul, seedOrtaokulPaket } from "./seed-paketler";
import { backfillCatalog } from "./catalog-backfill";
import { UNIT_CURRICULUM } from "./sample-curriculum";
import { SAMPLE_QUESTION_SETS } from "./sample-questions";
import { addCurriculum, BANK_EXAMS, seedBankExams, seedSampleBank } from "./seed-ornek-havuz";

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Demo seed yalnızca yerel test veritabanı içindir.");

  // Demo hesabı silinmez, güncellenir: kimliği sabit kalır. Soru havuzu (QuestionSource / QuestionItem ve
  // storage/<ownerId>/ dosyaları) seed'e dahil değildir; hesap yeniden oluşturulsaydı sahipsiz kalırdı.
  const demo = { name: "Örnek Kurum", email: "demo@derstakip.com", passwordHash: await bcrypt.hash("demo1234", 10) };
  const existing =
    (await prisma.user.findUnique({ where: { email: demo.email } })) ??
    (await prisma.user.findUnique({ where: { email: "demo@sinavkur.com" } }));
  const user = existing
    ? await prisma.user.update({ where: { id: existing.id }, data: demo })
    : await prisma.user.create({ data: demo });

  // Örnek Kurum > Örnek Lise (Örgün lise) + Örnek Dahili (Dahili ders). Lise birimi eski demo kaydıdır (kimliği hesabın kimliği).
  const group =
    (await prisma.institutionGroup.findFirst({ where: { name: "Örnek Kurum" } })) ??
    (await prisma.institutionGroup.create({ data: { name: "Örnek Kurum" } }));
  const lise = { name: "Örnek Lise", type: "HIGH_SCHOOL", groupId: group.id };
  await prisma.institution.upsert({ where: { id: user.id }, create: { id: user.id, ...lise }, update: lise });
  const dahili =
    (await prisma.institution.findFirst({ where: { groupId: group.id, type: "INTERNAL_COURSES", name: "Örnek Dahili" } })) ??
    (await prisma.institution.create({ data: { name: "Örnek Dahili", type: "INTERNAL_COURSES", groupId: group.id } }));
  const unit = async (name: string, type: string) =>
    (await prisma.institution.findFirst({ where: { groupId: group.id, type, name } })) ??
    (await prisma.institution.create({ data: { name, type, groupId: group.id } }));
  const ortaokul = await unit("Örnek Ortaokul", "MIDDLE_SCHOOL");
  const acik = await unit("Örnek Açık Lise", "OPEN_HIGH_SCHOOL");
  for (const institutionId of [user.id, dahili.id, ortaokul.id, acik.id]) {
    await prisma.institutionMembership.upsert({
      where: { userId_institutionId: { userId: user.id, institutionId } },
      create: { userId: user.id, institutionId, role: "OWNER" },
      update: { role: "OWNER" },
    });
  }

  const liseClasses = await seedLise(prisma, user.id);
  await seedDahili(prisma, dahili.id, liseClasses);
  await seedOrtaokul(prisma, ortaokul.id);
  await seedAcikLise(prisma, acik.id);
  // Birimlerin derslerine ve planlarına uyan ek müfredat (katalog bağları aşağıdaki backfill'de kurulur)
  const units = { lise: user.id, dahili: dahili.id, ortaokul: ortaokul.id, acik: acik.id } as const;
  for (const [key, id] of Object.entries(units) as [keyof typeof units, string][]) await addCurriculum(prisma, id, UNIT_CURRICULUM[key]);
  // Eğitim yılı, dönemler ve yerleşimler; ardından örnek verideki ders / düzey adlarından ders kataloğu ve bağlar
  const years = {
    lise: await prepareYear(prisma, user.id, ["1. dönem", "2. dönem"]),
    dahili: await prepareYear(prisma, dahili.id, ["1. devre", "2. devre"]),
    ortaokul: await prepareYear(prisma, ortaokul.id, ["1. dönem", "2. dönem"]),
    acik: await prepareYear(prisma, acik.id, ["1. dönem", "2. dönem"]),
  };
  for (const id of [user.id, dahili.id, ortaokul.id, acik.id]) await backfillCatalog(prisma, id, { apply: true });
  // Tür paketleri (okul notları, ezber, devre karnesi, bildirim, dönem dersleri, dönem denemesi)
  await seedLisePaket(prisma, user.id, years.lise);
  await seedDahiliPaket(prisma, dahili.id, years.dahili);
  await seedOrtaokulPaket(prisma, ortaokul.id, years.ortaokul);
  await seedAcikLisePaket(prisma, acik.id, years.acik);
  // Demo soru havuzu (müfredat ve katalog hazır olduktan sonra: sorular kazanımlara bağlanır)
  for (const [key, id] of Object.entries(units) as [keyof typeof units, string][]) {
    const questions = await seedSampleBank(prisma, id, SAMPLE_QUESTION_SETS[key]);
    // Havuzdan kurulan sınav / denemeler ve sonuçları
    const exams = await seedBankExams(prisma, id, BANK_EXAMS[key]);
    console.log(`${key}: ${questions} demo sorusu, havuzdan ${exams.made} sınav, ${exams.results} sonuç`);
  }

  console.log("Seed tamamlandı → Örnek Kurum (Örnek Lise, Örnek Dahili, Örnek Ortaokul, Örnek Açık Lise); giriş: demo@derstakip.com / demo1234");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
