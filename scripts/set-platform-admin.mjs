import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Kullanım: npm run admin:set -- <e-posta> [ad soyad]");
  process.exit(1);
}

const prisma = new PrismaClient();
try {
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true, passwordHash: true, passwordUnitId: true } });
  const newPassword = existing ? await passwordForExisting(existing) : null;
  const newAccount = existing ? null : await accountForBootstrap();
  await prisma.$transaction(async (tx) => {
    const user = existing ?? await tx.user.create({ data: newAccount, select: { id: true } });
    if (newPassword) {
      // Şifre artık hiçbir birimin değil; eski oturumlar, yapay zekâ bağlantıları ve davetler kapanır
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash: newPassword, passwordUnitId: null, passwordLinkHash: null, passwordLinkExpiresAt: null, sessionVersion: { increment: 1 } },
      });
      await tx.mcpOAuthGrant.deleteMany({ where: { userId: user.id } });
      await tx.institutionMembership.updateMany({ where: { userId: user.id }, data: { managesPassword: false } });
      await tx.invite.deleteMany({ where: { userId: user.id } });
    }
    await tx.platformAdmin.upsert({ where: { id: 1 }, create: { userId: user.id }, update: { userId: user.id } });
  });
  console.log(`Platform yöneticisi atandı: ${email}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

async function accountForBootstrap() {
  const name = process.argv.slice(3).join(" ").trim();
  const password = process.env.PLATFORM_ADMIN_PASSWORD ?? "";
  if (!name || !password) throw new Error("Yeni yönetici hesabı için ad soyad ve PLATFORM_ADMIN_PASSWORD girin.");
  if (name.length > 120) throw new Error("Ad soyad 120 karakteri geçmemeli.");
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Geçerli bir e-posta girin.");
  return { name, email, passwordHash: await hashPassword(password) };
}

/** Var olan hesap: PLATFORM_ADMIN_PASSWORD verilirse şifresi değişir. Şifresi yoksa ya da bir birimin davetiyle belirlendiyse zorunludur. */
async function passwordForExisting({ passwordHash, passwordUnitId }) {
  const password = process.env.PLATFORM_ADMIN_PASSWORD ?? "";
  if (password) return hashPassword(password);
  if (!passwordHash || passwordUnitId)
    throw new Error("Bu hesabın şifresi henüz yok ya da bir birimin davetiyle belirlenmiş. Yeni şifreyi PLATFORM_ADMIN_PASSWORD ile verin.");
  return null;
}

async function hashPassword(password) {
  if (password.length < 8 || bcrypt.truncates(password)) throw new Error("Şifre en az 8 karakter ve en fazla 72 bayt olmalı.");
  return bcrypt.hash(password, 10);
}
