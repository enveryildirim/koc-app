import { prisma } from "@/shared/db";
import { issueSecretToken, openToken, sealToken, tokenHash } from "@/shared/secret-token";
import { accessLinkActive } from "./access-policy";
import { createStaffSession } from "./session";

/*
 * Kişisel giriş linkleri (öğretmen / etüt mesulü). Link, sahibinin anahtarıdır: şifre yoktur.
 * Öğretmen kaydı schedule modülündedir; ad ve rol buraya schedule tarafından eşitlenir (`syncAccessLink`).
 */

type Person = { id: string; name: string; role: string };

/** Linki oluşturur ya da yeniler. Yenilenince eski linkle açılmış oturumlar kapanır. Yeni anahtarı döndürür. */
export async function issueAccessLink(ownerId: string, t: Person) {
  await prisma.accessLink.deleteMany({ where: { ownerId, teacherId: t.id } });
  const { token, hash, sealed } = issueSecretToken();
  await prisma.accessLink.create({ data: { ownerId, teacherId: t.id, name: t.name, role: t.role, tokenHash: hash, tokenSealed: sealed } });
  return token;
}

/** Linki kaldırır; bu linkle açılmış oturumlar da kapanır. */
export async function revokeAccessLink(ownerId: string, teacherId: string) {
  await prisma.accessLink.deleteMany({ where: { ownerId, teacherId } });
}

/** Öğretmenin adı ya da rolü değişince linkteki bilgiyi günceller (link varsa). */
export async function syncAccessLink(ownerId: string, t: Person) {
  await prisma.accessLink.updateMany({ where: { ownerId, teacherId: t.id }, data: { name: t.name, role: t.role } });
}

/**
 * Kurumun linkleri, öğretmen kimliğine göre. `token` şifreli kopyadan açılır (açılamazsa null: link yenilenmeli);
 * `expired`: 90 gün kullanılmadığı için geçersiz.
 */
export async function accessLinksOf(ownerId: string) {
  const list = await prisma.accessLink.findMany({ where: { ownerId }, select: { teacherId: true, tokenSealed: true, createdAt: true, lastUsedAt: true } });
  const now = Date.now();
  return new Map(list.map(({ tokenSealed, ...l }) => [l.teacherId, { ...l, token: openToken(tokenSealed), expired: !accessLinkActive(l, now) }]));
}

/** Herkese açık: linkle giriş. Geçerliyse oturum açar ve rolü döndürür; değilse (yok, süresi dolmuş) null. */
export async function signInWithAccessLink(token: string) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const link = await prisma.accessLink.findUnique({ where: { tokenHash: tokenHash(token) } });
  if (!link || !accessLinkActive(link)) return null;
  await prisma.accessLink.update({ where: { id: link.id }, data: { lastUsedAt: new Date() } });
  await createStaffSession(link.ownerId, link.id);
  return link.role;
}

/** Açılışta: eski düz metin anahtarları özet + şifreli kopyaya taşır (instrumentation-node). Taşınan sayısını döndürür. */
export async function sealLegacyAccessLinks() {
  const rows = await prisma.accessLink.findMany({ where: { token: { not: null } }, select: { id: true, token: true } });
  for (const { id, token } of rows) {
    if (token) await prisma.accessLink.update({ where: { id }, data: { token: null, tokenHash: tokenHash(token), tokenSealed: sealToken(token) } });
  }
  return rows.length;
}
