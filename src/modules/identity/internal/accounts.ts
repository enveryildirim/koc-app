import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { conflict, invalid, unauthorized } from "@/shared/errors";
import { adminOrThrow } from "./institutions";
import { createSession } from "./session";

/** Kullanıcı yokken de bir karşılaştırma yapılır: yanıt süresi e-postanın kayıtlı olup olmadığını ele vermesin. */
let dummyHash: Promise<string> | null = null;
const dummy = () => (dummyHash ??= bcrypt.hash("kullanici-yok", 10));

/** E-posta + şifre ile giriş yapar ve oturum çerezini yazar. */
export async function login(body: Record<string, unknown>) {
  const user = await prisma.user.findUnique({
    where: { email: String(body.email ?? "").toLowerCase().trim() },
    include: { platformAdmin: { select: { id: true } }, memberships: { orderBy: [{ createdAt: "asc" }, { institutionId: "asc" }], take: 1 } },
  });
  const ok = await bcrypt.compare(String(body.password ?? ""), user?.passwordHash ?? (await dummy()));
  if (!user || !ok) {
    throw unauthorized("E-posta veya şifre hatalı.");
  }
  const first = user.memberships[0];
  await createSession(user.id, first?.institutionId);
  if (user.platformAdmin?.id === 1) return { redirectTo: "/admin" };
  return { redirectTo: first?.role === "OWNER" ? "/kurum" : "/sorular" };
}

export async function createAccount(body: Record<string, unknown> | null) {
  await adminOrThrow();
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!name || name.length > 120) throw invalid("1–120 karakterlik bir ad soyad girin.");
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw invalid("Geçerli bir e-posta girin.");
  if (password.length < 8) throw invalid("Şifre en az 8 karakter olmalı.");
  if (bcrypt.truncates(password)) throw invalid("Şifre 72 baytı geçmemeli.");
  const passwordHash = await bcrypt.hash(password, 10);
  try {
    return await prisma.user.create({ data: { name, email, passwordHash }, select: { id: true, name: true, email: true } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw conflict("Bu e-posta ile kayıtlı bir hesap var.");
    }
    throw error;
  }
}

/** Kurumun görünen adı (karnelerde başlık olarak kullanılır). */
export async function institutionName(ownerId: string) {
  const u = await prisma.institution.findUnique({ where: { id: ownerId }, select: { name: true } });
  return u?.name ?? "";
}

/**
 * Yerel araçlar (MCP sunucusu) için kurum kimliği: e-posta verilirse o hesap; verilmezse veritabanında tek hesap varsa o.
 * Oturum / şifre sorulmaz: yalnızca veritabanının bulunduğu makinede çalışan süreçler kullanır.
 */
export async function resolveLocalOwner(email?: string, institutionId?: string) {
  const e = String(email ?? "").toLowerCase().trim();
  const id = institutionId?.trim();
  const institutions = await prisma.institution.findMany({
    where: { ...(id ? { id } : {}), ...(e ? { memberships: { some: { role: "OWNER", user: { email: e } } } } : {}) },
    select: { id: true, name: true }, take: 2,
  });
  if (institutions.length === 1) return institutions[0];
  throw invalid(institutions.length ? "Birden fazla kurum var. MCP_OWNER_INSTITUTION_ID ile kurum seçin." : "Verilen seçimle eşleşen kurum bulunamadı.");
}
