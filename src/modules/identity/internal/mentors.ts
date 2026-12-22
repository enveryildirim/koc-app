import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { conflict, invalid, notFound } from "@/shared/errors";
import { parse, z } from "@/shared/validation";
import { revokeAccessLink } from "./access";
import { landingOf, passwordSetElsewhere, PASSWORD_ELSEWHERE } from "./access-policy";
import { adminOrThrow } from "./institutions";
import { closeAccountAccess, createSession } from "./session";

/*
 * Etüt mesulü hesabı: mesul, kurum yöneticisi gibi e-posta ve şifreyle girer (kişisel link yerine).
 * Hesabı kurum yöneticisi Personel ekranından açar; mesul şifresini tek kullanımlık davet bağlantısıyla belirler.
 * Üyelik (role = MENTOR) personel kaydına (Teacher.id, schedule) bağlıdır; kayıt silinir ya da öğretmene dönerse üyelik kalkar.
 */

type Db = Prisma.TransactionClient;

const INVITE_DAYS = 7;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Yeni davet bağlantısı; aynı kişinin bu kurumdaki eski daveti silinir. Düz anahtarı döndürür (yalnız bir kez gösterilir). */
async function issueInvite(userId: string, institutionId: string) {
  const token = randomBytes(24).toString("base64url");
  await prisma.invite.deleteMany({ where: { userId, institutionId } });
  await prisma.invite.create({
    data: { userId, institutionId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) },
  });
  return token;
}

/**
 * Hesap (User) kurumlar arasında ortaktır; şifresi de ortaktır. Bir kurum yalnızca tümüyle kendisine ait bir hesaba
 * şifre belirleme bağlantısı verebilir: platform yöneticisi değil, başka kurumda üyeliği yok ve (istenirse) başka
 * kurumdan bekleyen daveti yok. Yoksa A kurumu, B'nin daveti bekleyen hesabına kendi davetini alıp B'ye girebilir.
 */
async function soleAccountOf(userId: string, institutionId: string, opts: { pendingInvites: boolean }, db: Db = prisma) {
  const u = await db.user.findUnique({
    where: { id: userId },
    select: {
      platformAdmin: { select: { id: true } },
      memberships: { where: { institutionId: { not: institutionId } }, select: { institutionId: true }, take: 1 },
      invites: { where: { institutionId: { not: institutionId }, usedAt: null, expiresAt: { gt: new Date() } }, select: { id: true }, take: 1 },
    },
  });
  if (!u || u.platformAdmin || u.memberships.length) return false;
  return !(opts.pendingInvites && u.invites.length);
}

/**
 * Bir kurum şifresi olan hesabın şifresini yalnızca şifre ilk kez o kurumun davetiyle belirlendiyse yeniden
 * belirletebilir: üyelikte `managesPassword`. Başka üyeliği olmayan hesap da kurumun değildir: platform yöneticisinin
 * açıp henüz birime bağlamadığı ya da üyeliği kaldırılmış bir hesabı, e-postasını bilen kurum mesul olarak bağlayıp
 * şifre bağlantısı alarak ele geçiremesin.
 */
async function managesPassword(userId: string, institutionId: string, db: Db = prisma) {
  const m = await db.institutionMembership.findUnique({
    where: { userId_institutionId: { userId, institutionId } }, select: { managesPassword: true },
  });
  return !!m?.managesPassword;
}

const NOT_OURS = "Bu hesabın şifresi bu birimde belirlenmedi; buradan sıfırlanamaz. Kişi kendi şifresiyle girsin, unuttuysa platform yöneticisine başvursun.";

export type MentorAccount ={ email: string; status: "active" | "invited"; inviteExpiresAt: string | null };

/** Kurumun mesul hesapları, personel kimliğine göre. "invited": şifre henüz belirlenmedi. */
export async function mentorAccountsOf(ownerId: string) {
  const rows = await prisma.institutionMembership.findMany({
    where: { institutionId: ownerId, role: "MENTOR", teacherId: { not: null } },
    select: { teacherId: true, user: { select: { email: true, passwordHash: true, invites: { where: { institutionId: ownerId, usedAt: null }, select: { expiresAt: true } } } } },
  });
  return new Map<string, MentorAccount>(
    rows.flatMap((r) => r.teacherId ? [[
      r.teacherId,
      { email: r.user.email, status: r.user.passwordHash ? "active" : "invited", inviteExpiresAt: r.user.invites[0]?.expiresAt.toISOString() ?? null },
    ] as const] : []),
  );
}

const EMAIL_MSG = "Geçerli bir e-posta girin.";
const AccountInput = z.object({
  email: z.string(EMAIL_MSG).trim().toLowerCase().max(254, EMAIL_MSG).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, EMAIL_MSG),
});

/**
 * Etüt mesulüne hesap açar ya da var olan hesabı mesul olarak kuruma bağlar. Mesulün kişisel linki kaldırılır.
 * Hesabın şifresi yoksa davet bağlantısı döner (`token`); şifresi olan hesap kendi şifresiyle girer (`token: null`).
 */
export async function openMentorAccount(ownerId: string, teacher: { id: string; name: string; role: string }, input: unknown) {
  if (teacher.role !== "MENTOR") throw invalid("Hesap yalnızca etüt mesulüne açılır.");
  const { email } = parse(AccountInput, input ?? {});
  const linked = await prisma.institutionMembership.findFirst({ where: { institutionId: ownerId, teacherId: teacher.id }, select: { userId: true } });
  if (linked) throw conflict("Bu etüt mesulünün hesabı zaten var.");

  const user = (await prisma.user.findUnique({ where: { email }, select: { id: true, passwordHash: true } }))
    ?? (await prisma.user.create({ data: { name: teacher.name, email, passwordHash: "" }, select: { id: true, passwordHash: true } }));
  const membership = await prisma.institutionMembership.findUnique({ where: { userId_institutionId: { userId: user.id, institutionId: ownerId } } });
  if (membership?.role === "OWNER") throw conflict("Bu e-posta kurumun yöneticisine ait.");
  if (membership?.role === "MENTOR") throw conflict("Bu e-posta başka bir etüt mesulüne bağlı.");
  // Şifresi olmayan hesaba davet verilecek: hesap başka bir kurumla paylaşılıyorsa (ya da orada davet bekliyorsa) verilmez
  if (!user.passwordHash && !(await soleAccountOf(user.id, ownerId, { pendingInvites: true }))) {
    throw conflict("Bu e-postaya başka bir kurum davet göndermiş. Kişi önce o daveti kabul edip şifresini belirlesin, sonra buradan bağlayın.");
  }

  const key = { userId: user.id, institutionId: ownerId };
  await prisma.$transaction(async (tx) => {
    await tx.institutionMembership.upsert({
      where: { userId_institutionId: key },
      // Şifresiz hesaba bu kurum davet verir, şifresini de bu kurum yönetir; şifresi olan hesap kendi şifresiyle kalır
      create: { ...key, role: "MENTOR", teacherId: teacher.id, managesPassword: !user.passwordHash },
      update: { role: "MENTOR", teacherId: teacher.id, managesPassword: !user.passwordHash },
    });
    // Şifreyi başka birimin daveti belirlediyse o birim şifreyi biliyor olabilir: bu birime de girebilirdi. Yazdıktan sonra
    // okunur: o birim aynı anda şifre belirletiyorsa ikisinden biri geri alınır (acceptInvite)
    const account = await tx.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordUnitId: true } });
    if (passwordSetElsewhere(account, ownerId)) throw conflict(PASSWORD_ELSEWHERE);
  });
  await revokeAccessLink(ownerId, teacher.id);
  return { token: user.passwordHash ? null : await issueInvite(user.id, ownerId) };
}

/**
 * Davet bağlantısını yeniler (şifre unutulduğunda sıfırlama da budur). Hesap başka bir kurumda da kullanılıyorsa
 * ya da platform yöneticisiyse, ya da şifresi bu kurumun davetiyle açılmadıysa (`managesPassword`) şifresi buradan sıfırlanamaz:
 * bir kurum başkasının hesabını ele geçiremesin.
 */
export async function renewMentorInvite(ownerId: string, teacherId: string) {
  const m = await prisma.institutionMembership.findFirst({
    where: { institutionId: ownerId, teacherId, role: "MENTOR" },
    select: { userId: true },
  });
  if (!m) throw notFound("Bu etüt mesulünün hesabı yok.");
  // Şifre belirlenmiş olsun olmasın: hesap başka kurumla paylaşılıyorsa bu kurum şifre bağlantısı veremez
  if (!(await soleAccountOf(m.userId, ownerId, { pendingInvites: true }))) {
    throw conflict("Bu hesap başka bir kurumda da kullanılıyor; şifresini yalnızca sahibi değiştirebilir.");
  }
  // Şifresi başka yerde belirlenmiş hesabın (ör. var olan hesap mesul olarak bağlandıysa) şifresi buradan sıfırlanamaz
  if (!(await managesPassword(m.userId, ownerId))) throw conflict(NOT_OURS);
  return { token: await issueInvite(m.userId, ownerId) };
}

/** Mesul hesabının bu kurumdaki üyeliğini ve davetini kaldırır; kişinin bu kurumdaki oturumu bir sonraki istekte kapanır. */
export async function removeMentorAccount(ownerId: string, teacherId: string) {
  const m = await prisma.institutionMembership.findFirst({ where: { institutionId: ownerId, teacherId, role: "MENTOR" }, select: { userId: true } });
  if (!m) return;
  await prisma.$transaction([
    prisma.invite.deleteMany({ where: { userId: m.userId, institutionId: ownerId } }),
    prisma.institutionMembership.delete({ where: { userId_institutionId: { userId: m.userId, institutionId: ownerId } } }),
  ]);
}

const EmailInput = z.object({ email: z.string(EMAIL_MSG).trim().toLowerCase().min(1, EMAIL_MSG).max(254, EMAIL_MSG) });

/**
 * Platform yöneticisi: var olan hesaba tek kullanımlık şifre bağlantısı verir (eskisi geçersiz olur). Kişi yeni şifresini
 * belirleyene kadar eski şifre çalışır. Belirlenen şifre hiçbir birime ait sayılmaz: hesap başka birimlere de bağlanabilir.
 */
export async function issuePasswordLink(input: unknown) {
  await adminOrThrow();
  const { email } = parse(EmailInput, input ?? {});
  const token = randomBytes(24).toString("base64url");
  const { count } = await prisma.user.updateMany({
    where: { email },
    data: { passwordLinkHash: hashToken(token), passwordLinkExpiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) },
  });
  if (!count) throw notFound("Bu e-postayla kayıtlı bir hesap bulunamadı.");
  return { token };
}

/** Herkese açık: davet ya da şifre bağlantısının sahibi ve kurumu (platform yöneticisinin bağlantısında kurum yok); geçersiz, kullanılmış ya da süresi dolmuşsa null. */
export async function lookupInvite(token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const invite = await prisma.invite.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { usedAt: true, expiresAt: true, user: { select: { name: true, email: true, passwordHash: true } }, institution: { select: { name: true } } },
  });
  if (!invite) {
    const user = await prisma.user.findFirst({
      where: { passwordLinkHash: hashToken(token), passwordLinkExpiresAt: { gt: new Date() } }, select: { name: true, email: true, passwordHash: true },
    });
    return user && { name: user.name, email: user.email, institution: null, reset: !!user.passwordHash };
  }
  if (invite.usedAt || invite.expiresAt < new Date()) return null;
  return { name: invite.user.name, email: invite.user.email, institution: invite.institution.name, reset: !!invite.user.passwordHash };
}

const PASSWORD_MSG = "Şifre en az 8 karakter olmalı.";
const AcceptInput = z.object({
  token: z.string("Bağlantı geçersiz.").regex(/^[A-Za-z0-9_-]{20,64}$/, "Bağlantı geçersiz."),
  password: z.string(PASSWORD_MSG).min(8, PASSWORD_MSG).refine((p) => !bcrypt.truncates(p), "Şifre 72 baytı geçmemeli."),
});

/**
 * Herkese açık: davetle şifre belirler, oturum açar. Bağlantı tek kullanımlıktır; hesabın başka cihazlardaki
 * oturumları ve yapay zekâ bağlantıları kapanır (şifre sıfırlamada eski erişimler kalmasın).
 */
export async function acceptInvite(input: unknown) {
  const { token, password } = parse(AcceptInput, input ?? {});
  const tokenHash = hashToken(token);
  const invite = await prisma.invite.findUnique({ where: { tokenHash } });
  if (!invite) return acceptPasswordLink(tokenHash, password);
  if (invite.usedAt || invite.expiresAt < new Date()) throw invalid(BAD_LINK);
  const { userId, institutionId } = invite;
  const passwordHash = await bcrypt.hash(password, 10);
  const version = await prisma.$transaction(async (tx) => {
    // Aynı bağlantının iki kez kullanılmasını önler: yalnız kullanılmamış davet işaretlenir (ret olursa geri alınır)
    const used = await tx.invite.updateMany({ where: { id: invite.id, usedAt: null }, data: { usedAt: new Date() } });
    if (!used.count) throw invalid("Bu davet bağlantısı zaten kullanıldı.");
    // Davet verildikten sonra hesap başka bir kuruma bağlandıysa (ya da önceden verilmiş bir davetse) bu kurumun
    // bağlantısı ortak şifreyi belirleyemez
    if (!(await soleAccountOf(userId, institutionId, { pendingInvites: false }, tx))) {
      throw invalid("Bu hesap başka bir kurumda da kullanılıyor; bu bağlantıyla şifre belirlenemez. Kurum yöneticinize başvurun.");
    }
    // Bağlantıyı veren kurum hesabın şifresini yönetmiyorsa (ya da artık üye değilse) şifre buradan belirlenemez
    if (!(await managesPassword(userId, institutionId, tx))) throw invalid(NOT_OURS);
    // Eski oturumlar ve hesabın onayladığı yapay zekâ bağlantıları kapanır
    return closeAccountAccess(tx, userId, { passwordHash, passwordUnitId: institutionId });
  });
  await createSession(userId, version, institutionId);
  return { redirectTo: "/kurum" };
}

const BAD_LINK = "Bu bağlantı geçersiz ya da süresi dolmuş. Bağlantıyı veren yöneticiden yenisini isteyin.";

/**
 * Platform yöneticisinin bağlantısıyla şifre belirleme. Şifre artık hiçbir birimin değildir: birimlerin şifre yönetimi ve
 * bekleyen davetleri kalkar; eski şifreyi bilen birim hesaba bir daha giremez.
 */
async function acceptPasswordLink(tokenHash: string, password: string) {
  const valid = { passwordLinkHash: tokenHash, passwordLinkExpiresAt: { gt: new Date() } };
  const user = await prisma.user.findFirst({
    where: valid,
    select: {
      id: true, platformAdmin: { select: { id: true } },
      memberships: { orderBy: [{ createdAt: "asc" }, { institutionId: "asc" }], take: 1, select: { institutionId: true, role: true } },
    },
  });
  if (!user) throw invalid(BAD_LINK);
  const passwordHash = await bcrypt.hash(password, 10);
  const version = await prisma.$transaction(async (tx) => {
    const used = await tx.user.updateMany({ where: { id: user.id, ...valid }, data: { passwordLinkHash: null, passwordLinkExpiresAt: null } });
    if (!used.count) throw invalid(BAD_LINK);
    await tx.institutionMembership.updateMany({ where: { userId: user.id }, data: { managesPassword: false } });
    await tx.invite.deleteMany({ where: { userId: user.id } });
    return closeAccountAccess(tx, user.id, { passwordHash, passwordUnitId: null });
  });
  const first = user.memberships[0];
  await createSession(user.id, version, first?.institutionId);
  return { redirectTo: landingOf(user.platformAdmin?.id === 1, first?.role) };
}
