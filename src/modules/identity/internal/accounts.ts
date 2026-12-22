import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { conflict, invalid, unauthorized } from "@/shared/errors";
import { parse, z } from "@/shared/validation";
import { adminOrThrow } from "./institutions";
import { landingOf } from "./access-policy";
import { createSession } from "./session";

/** Kullanıcı yokken de bir karşılaştırma yapılır: yanıt süresi e-postanın kayıtlı olup olmadığını ele vermesin. */
let dummyHash: Promise<string> | null = null;
const dummy = () => (dummyHash ??= bcrypt.hash("kullanici-yok", 10));

/**
 * Giriş girdisi hiçbir zaman 400 ile reddedilmez: eksik ya da bozuk alan boş sayılır ve aynı yoldan
 * "E-posta veya şifre hatalı." döner (yanıt, hesabın var olup olmadığını ele vermesin).
 */
const loginText = z.union([z.string(), z.number()]).transform(String).catch("");
const LoginInput = z
  .object({
    email: loginText.transform((e) => e.toLowerCase().trim()),
    password: loginText,
  })
  .catch({ email: "", password: "" });

/** E-posta + şifre ile giriş yapar ve oturum çerezini yazar. */
export async function login(input: unknown) {
  const { email, password } = parse(LoginInput, input);
  const user = await prisma.user.findUnique({
    where: { email },
    include: { platformAdmin: { select: { id: true } }, memberships: { orderBy: [{ createdAt: "asc" }, { institutionId: "asc" }], take: 1 } },
  });
  // Davetle açılmış ama şifresi henüz belirlenmemiş hesabın özeti boştur: girişe kapalı
  const ok = await bcrypt.compare(password, user?.passwordHash || (await dummy()));
  if (!user || !user.passwordHash || !ok) {
    throw unauthorized("E-posta veya şifre hatalı.");
  }
  const first = user.memberships[0];
  // Şifreyle aynı okumadaki sürüm: şifre bu sırada değiştiyse eski şifreyle açılan oturum geçersizdir
  await createSession(user.id, user.sessionVersion, first?.institutionId);
  return { redirectTo: landingOf(user.platformAdmin?.id === 1, first?.role) };
}

const NAME_MSG = "1–120 karakterlik bir ad soyad girin.";
const EMAIL_MSG = "Geçerli bir e-posta girin.";
const PASSWORD_MSG = "Şifre en az 8 karakter olmalı.";

const AccountInput = z.object({
  name: z.string(NAME_MSG).trim().min(1, NAME_MSG).max(120, NAME_MSG),
  email: z
    .string(EMAIL_MSG)
    .trim()
    .toLowerCase()
    .max(254, EMAIL_MSG)
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, EMAIL_MSG),
  password: z
    .string(PASSWORD_MSG)
    .min(8, PASSWORD_MSG)
    .refine((p) => !bcrypt.truncates(p), "Şifre 72 baytı geçmemeli."),
});

/** Gövde yoksa (bozuk JSON) ilk eksik alanın iletisi döner. */
export async function createAccount(input: unknown) {
  await adminOrThrow();
  const { name, email, password } = parse(AccountInput, input ?? {});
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
