import { cache } from "react";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/shared/db";
import { authSecret, secureCookies } from "./config";

const COOKIE = "sk_session";

export type Staff = { teacherId: string; name: string; role: "TEACHER" | "MENTOR"; linkId: string };
export type MembershipRole = "OWNER" | "MEMBER";
type InstitutionChoice = { id: string; name: string; role: MembershipRole };
type Account = { id: string; name: string; email: string };
type AccountSession = {
  account: Account;
  ownerId: string | null;
  staff: null;
  active: InstitutionChoice | null;
  institutions: InstitutionChoice[];
  admin: boolean;
};
export type Session = AccountSession | { account: null; ownerId: string; staff: Staff; active: null; institutions: []; admin: false };

async function sign(payload: Record<string, string>, sub: string) {
  const token = await new SignJWT(payload).setProtectedHeader({ alg: "HS256" }).setSubject(sub).setIssuedAt().setExpirationTime("30d").sign(authSecret());
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: secureCookies(), sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
}

export async function createSession(userId: string, institutionId?: string) {
  await sign(institutionId ? { institutionId } : {}, userId);
}

export async function createStaffSession(ownerId: string, linkId: string) {
  await sign({ lid: linkId }, ownerId);
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

/** Seçilen kurum bir oturum tercihi. Erişim her istekte güncel üyelikten doğrulanır. */
async function accountSession(userId: string, requested: unknown): Promise<AccountSession | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true, name: true, email: true,
      platformAdmin: { select: { id: true } },
      memberships: { orderBy: [{ createdAt: "asc" }, { institutionId: "asc" }], select: { role: true, institution: { select: { id: true, name: true } } } },
    },
  });
  if (!user) return null;
  const { memberships, platformAdmin, ...account } = user;
  const institutions = memberships.flatMap<InstitutionChoice>(({ institution, role }) =>
    role === "OWNER" || role === "MEMBER" ? [{ ...institution, role }] : [],
  );
  const active = typeof requested === "string" ? institutions.find((institution) => institution.id === requested) ?? null : institutions[0] ?? null;
  return { account, ownerId: active?.id ?? null, staff: null, active, institutions, admin: platformAdmin?.id === 1 };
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
    if (typeof payload.lid !== "string") return await accountSession(payload.sub, payload.institutionId);
    const link = await prisma.accessLink.findFirst({ where: { id: payload.lid, ownerId: payload.sub } });
    if (!link) return null;
    return {
      ownerId: link.ownerId, account: null, active: null, institutions: [], admin: false,
      staff: { teacherId: link.teacherId, name: link.name, role: link.role === "MENTOR" ? "MENTOR" : "TEACHER", linkId: link.id },
    };
  } catch {
    return null;
  }
});

/** Kurum panelindeki mevcut çağrılar için id, aktif kurumun kimliğidir. */
export async function getUser(session?: Session | null) {
  const s = session === undefined ? await getSession() : session;
  if (!s) return null;
  if (s.account && s.active?.role === "OWNER") {
    return { id: s.active.id, name: s.active.name, email: s.account.email, staff: null };
  }
  if (!s.ownerId || s.staff?.role !== "MENTOR") return null;
  const institution = await prisma.institution.findUnique({ where: { id: s.ownerId }, select: { id: true, name: true } });
  return institution ? { ...institution, email: "", staff: s.staff } : null;
}

export async function requireUser(session?: Session | null) {
  const current = session === undefined ? await getSession() : session;
  const user = await getUser(current);
  if (user) return user;
  if (current?.staff) redirect("/ogretmen");
  if (current?.account) redirect("/sorular");
  redirect("/giris");
}
