import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { seedKurum } from "./seed-kurum";
import { backfillCatalog } from "./catalog-backfill";

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Demo seed yalnızca yerel test veritabanı içindir.");

  // Demo hesabı silinmez, güncellenir: kimliği sabit kalır. Soru havuzu (QuestionSource / QuestionItem ve
  // storage/<ownerId>/ dosyaları) seed'e dahil değildir; hesap yeniden oluşturulsaydı sahipsiz kalırdı.
  const demo = { name: "Örnek Eğitim Kurumu", email: "demo@derstakip.com", passwordHash: await bcrypt.hash("demo1234", 10) };
  const existing =
    (await prisma.user.findUnique({ where: { email: demo.email } })) ??
    (await prisma.user.findUnique({ where: { email: "demo@sinavkur.com" } }));
  const user = existing
    ? await prisma.user.update({ where: { id: existing.id }, data: demo })
    : await prisma.user.create({ data: demo });
  await prisma.institution.upsert({ where: { id: user.id }, create: { id: user.id, name: demo.name }, update: {} });
  await prisma.institutionMembership.upsert({
    where: { userId_institutionId: { userId: user.id, institutionId: user.id } },
    create: { userId: user.id, institutionId: user.id, role: "OWNER" },
    update: {},
  });

  await seedKurum(prisma, user.id);
  // Örnek verideki ders / düzey adlarından ders kataloğu ve bağlar
  await backfillCatalog(prisma, user.id, { apply: true });

  console.log("Seed tamamlandı → giriş: demo@derstakip.com / demo1234");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
