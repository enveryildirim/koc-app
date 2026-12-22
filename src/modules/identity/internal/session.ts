import { cache } from "react";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { authSecret, secureCookies } from "../config";
import { accessLinkActive } from "./access-policy";
import { toInstitutionType, type InstitutionType } from "../institution-types";

const COOKIE = "sk_session";

export type Staff = { teacherId: string; name: string; role: "TEACHER" | "MENTOR"; linkId: string };
/** OWNER: kurum yöneticisi. MENTOR: etüt mesulü (kurum paneli, yönetim ekranları hariç). MEMBER: soru havuzu. */
export type MembershipRole = "OWNER" | "MENTOR" | "MEMBER";
/**
 * Kişinin girebildiği birim. `teacherId`: MENTOR üyeliğinde mesulün personel kaydı. `type` ve `group`: birimin türü ve
 * bağlı olduğu kurum.
 */
export type InstitutionChoice = {
  id: string; name: string; role: MembershipRole; teacherId?: string;
  type: InstitutionType; group: { id: string; name: string };
};
type Account = { id: string; name: string; email: string };
type AccountSession = {
  account: Account;
  ownerId: string | null;
  staff: null;
  active: InstitutionChoice | null;
  institutions: InstitutionChoice[];
  admin: boolean;
  /** Çerezde doğrulanan oturum sürümü; yenilenen çerez bu sürümle imzalanır (createSession) */
  version: number;
};
export type Session = AccountSession | { account: null; ownerId: string; staff: Staff; active: null; institutions: []; admin: false };

async function sign(payload: Record<string, string | number>, sub: string) {
  const token = await new SignJWT(payload).setProtectedHeader({ alg: "HS256" }).setSubject(sub).setIssuedAt().setExpirationTime("30d").sign(authSecret());
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: secureCookies(), sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
}

/**
 * Hesap oturumu. Token kullanıcının oturum sürümünü (`sv`) taşır; sürüm artınca oturum geçersiz olur. `version` kimliğin
 * doğrulandığı andaki sürümdür, burada yeniden okunmaz: o sırada "Tüm cihazlardan çık" denirse çerez geçersiz doğar.
 */
export async function createSession(userId: string, version: number, institutionId?: string) {
  await sign({ sv: version, ...(institutionId ? { institutionId } : {}) }, userId);
}

export async function createStaffSession(ownerId: string, linkId: string) {
  await sign({ lid: linkId }, ownerId);
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

/**
 * Hesabın daha önce verdiği bütün erişimleri kapatır: oturum sürümü artar (eski oturum token'ları bir sonraki
 * istekte reddedilir) ve hesabın onayladığı yapay zekâ (MCP) bağlantıları silinir. `data` verilirse (şifre) aynı işlemde
 * yazılır. Yeni oturum sürümünü döndürür. Çalınan bir oturumla onaylanmış bağlantı, oturum kapatılınca ya da şifre sıfırlanınca kalmasın.
 */
export async function closeAccountAccess(tx: Prisma.TransactionClient, userId: string, data: Prisma.UserUpdateInput = {}) {
  const user = await tx.user.update({ where: { id: userId }, data: { ...data, sessionVersion: { increment: 1 } }, select: { sessionVersion: true } });
  await tx.mcpOAuthGrant.deleteMany({ where: { userId } });
  return user.sessionVersion;
}

export async function endAccountAccess(userId: string) {
  return prisma.$transaction((tx) => closeAccountAccess(tx, userId));
}

/**
 * Kullanıcının bütün cihazlardaki hesap oturumlarını ve yapay zekâ bağlantılarını kapatır (bu cihaz dahil).
 * Öğretmen link oturumları linkin iptaliyle kapanır, buradan etkilenmez.
 */
export async function revokeAllSessions() {
  const s = await getSession();
  if (s?.account) await endAccountAccess(s.account.id);
  await destroySession();
}

const SEEN_MS = 60 * 60_000;

/**
 * Üyeliğin son görülme anı (yönetim > Kullanım: birimde kimin ne zaman girdiği). Saatte bir yazılır; her istekte
 * yazılmaz. Yazılamazsa oturum etkilenmez.
 */
async function markSeen(userId: string, institutionId: string, lastSeenAt: Date | null) {
  const now = Date.now();
  if (lastSeenAt && now - lastSeenAt.getTime() < SEEN_MS) return;
  await prisma.institutionMembership.updateMany({ where: { userId, institutionId }, data: { lastSeenAt: new Date(now) } }).catch(() => {});
}

/** Seçilen kurum bir oturum tercihi. Erişim her istekte güncel üyelikten doğrulanır. */
async function accountSession(userId: string, requested: unknown, version: unknown): Promise<AccountSession | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true, name: true, email: true, sessionVersion: true,
      platformAdmin: { select: { id: true } },
      memberships: {
        orderBy: [{ createdAt: "asc" }, { institutionId: "asc" }],
        select: { role: true, teacherId: true, lastSeenAt: true, institution: { select: { id: true, name: true, type: true, group: { select: { id: true, name: true } } } } },
      },
    },
  });
  // Sürümü olmayan eski token'lar 0 sayılır: ilk "Tüm cihazlardan çık" ile onlar da kapanır
  if (!user || (typeof version === "number" ? version : 0) !== user.sessionVersion) return null;
  const { memberships, platformAdmin } = user;
  const account = { id: user.id, name: user.name, email: user.email };
  const institutions = memberships.flatMap<InstitutionChoice>(({ institution: { type, ...institution }, role, teacherId }) => {
    const choice = { ...institution, type: toInstitutionType(type) };
    return role === "OWNER" || role === "MEMBER" ? [{ ...choice, role }]
      : role === "MENTOR" && teacherId ? [{ ...choice, role, teacherId }]
      : [];
  });
  const active = typeof requested === "string" ? institutions.find((institution) => institution.id === requested) ?? null : institutions[0] ?? null;
  if (active) await markSeen(user.id, active.id, memberships.find((m) => m.institution.id === active.id)?.lastSeenAt ?? null);
  return { account, ownerId: active?.id ?? null, staff: null, active, institutions, admin: platformAdmin?.id === 1, version: user.sessionVersion };
}

/**
 * Geçerli oturum. İstek başına bir kez çözülür (React cache): layout, sayfa ve yardımcılar aynı isteği tekrar
 * doğrulamaz, kullanıcıyı tekrar okumaz.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, authSecret(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    if (typeof payload.lid !== "string") return await accountSession(payload.sub, payload.institutionId, payload.sv);
    const link = await prisma.accessLink.findFirst({ where: { id: payload.lid, ownerId: payload.sub } });
    if (!link || !accessLinkActive(link)) return null;
    // Oturumla yapılan işlem de linkin kullanımı sayılır (saatte bir yazılır): her gün çalışan öğretmenin linki düşmez
    if (!link.lastUsedAt || Date.now() - link.lastUsedAt.getTime() > SEEN_MS) {
      await prisma.accessLink.update({ where: { id: link.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
    }
    return {
      ownerId: link.ownerId, account: null, active: null, institutions: [], admin: false,
      staff: { teacherId: link.teacherId, name: link.name, role: link.role === "MENTOR" ? "MENTOR" : "TEACHER", linkId: link.id },
    };
  } catch {
    return null;
  }
});

/**
 * Kurum paneline giren kişi; id aktif kurumun kimliğidir.
 * - Kurum yöneticisi (OWNER): `manager: true`, `staff: null`.
 * - Etüt mesulü hesabı (MENTOR üyeliği): `staff` mesulün personel kaydı; yönetim ekranları kapalı.
 * - Etüt mesulü linki (geçiş dönemi, hesabı açılmamış mesul): hesap e-postası yok (`email: ""`).
 */
export type PanelUser = { id: string; name: string; email: string; staff: { teacherId: string; name: string } | null; manager: boolean };

export async function getUser(session?: Session | null): Promise<PanelUser | null> {
  const s = session === undefined ? await getSession() : session;
  if (!s) return null;
  if (s.account && s.active?.role === "OWNER") {
    return { id: s.active.id, name: s.active.name, email: s.account.email, staff: null, manager: true };
  }
  if (s.account && s.active?.role === "MENTOR" && s.active.teacherId) {
    return { id: s.active.id, name: s.active.name, email: s.account.email, staff: { teacherId: s.active.teacherId, name: s.account.name }, manager: false };
  }
  if (!s.ownerId || s.staff?.role !== "MENTOR") return null;
  const institution = await prisma.institution.findUnique({ where: { id: s.ownerId }, select: { id: true, name: true } });
  return institution ? { ...institution, email: "", staff: { teacherId: s.staff.teacherId, name: s.staff.name }, manager: false } : null;
}

export async function requireUser(session?: Session | null) {
  const current = session === undefined ? await getSession() : session;
  const user = await getUser(current);
  if (user) return user;
  if (current?.staff) redirect("/ogretmen");
  if (current?.account) redirect("/sorular");
  redirect("/giris");
}
