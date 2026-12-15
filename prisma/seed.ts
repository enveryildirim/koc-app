import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { seedDahili, seedLise } from "./seed-kurum";
import { backfillCatalog } from "./catalog-backfill";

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
  for (const institutionId of [user.id, dahili.id]) {
    await prisma.institutionMembership.upsert({
      where: { userId_institutionId: { userId: user.id, institutionId } },
      create: { userId: user.id, institutionId, role: "OWNER" },
      update: { role: "OWNER" },
    });
  }

  const liseClasses = await seedLise(prisma, user.id);
  await seedDahili(prisma, dahili.id, liseClasses);
  // Örnek verideki ders / düzey adlarından ders kataloğu ve bağlar
  await backfillCatalog(prisma, user.id, { apply: true });
  await backfillCatalog(prisma, dahili.id, { apply: true });

  console.log("Seed tamamlandı → Örnek Kurum (Örnek Lise, Örnek Dahili); giriş: demo@derstakip.com / demo1234");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
