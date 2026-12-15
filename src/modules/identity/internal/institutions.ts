import { redirect } from "next/navigation";
import { prisma } from "@/shared/db";
import { conflict, forbidden, notFound, unauthorized } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { createSession, getSession } from "./session";

export async function switchInstitution(institutionId: string) {
  const session = await getSession();
  if (!session?.account) throw unauthorized();
  const institution = session.institutions.find((choice) => choice.id === institutionId);
  if (!institution) throw forbidden("Bu kuruma üyeliğiniz yok.");
  await createSession(session.account.id, institution.id);
  return institution;
}

export async function adminOrThrow() {
  const session = await getSession();
  if (!session?.account) throw unauthorized();
  if (!session.admin) throw forbidden("Bu işlem platform yöneticisine açık.");
  return session.account;
}

export async function requireAdmin() {
  const session = await getSession();
  if (!session?.account) redirect("/giris");
  if (!session.admin) redirect("/sorular");
  return session.account;
}

export async function listInstitutionsForAdmin() {
  await adminOrThrow();
  return prisma.institution.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    include: { memberships: { orderBy: { createdAt: "asc" }, include: { user: { select: { id: true, name: true, email: true } } } } },
  });
}

const INSTITUTION_NAME_MSG = "1–120 karakterlik bir kurum adı girin.";
const InstitutionInput = z.object({
  name: z
    .string(INSTITUTION_NAME_MSG)
    .transform((n) => n.trim().replace(/\s+/g, " "))
    .pipe(z.string().min(1, INSTITUTION_NAME_MSG).max(120, INSTITUTION_NAME_MSG)),
});

/** Gövde: { name } */
export async function createInstitution(input: unknown) {
  await adminOrThrow();
  const { name } = parse(InstitutionInput, input ?? {});
  return prisma.institution.create({ data: { name } });
}

/** Gövde: { name } */
export async function renameInstitution(id: string, input: unknown) {
  await adminOrThrow();
  const { name } = parse(InstitutionInput, input ?? {});
  const result = await prisma.institution.updateMany({ where: { id }, data: { name } });
  if (!result.count) throw notFound("Kurum bulunamadı.");
  return { id, name };
}

export async function periodExamPreparationEnabled(ownerId: string) {
  const row = await prisma.institution.findUnique({ where: { id: ownerId }, select: { periodExamPreparation: true } });
  return row?.periodExamPreparation ?? false;
}

export async function requirePeriodExamPreparation(ownerId: string) {
  if (!await periodExamPreparationEnabled(ownerId)) throw forbidden("Bu kurumda dönem dersleriyle deneme hazırlama kapalı.");
}

export async function setPeriodExamPreparation(id: string, input: unknown) {
  await adminOrThrow();
  const { periodExamPreparation } = parse(z.object({ periodExamPreparation: z.boolean() }), input);
  const result = await prisma.institution.updateMany({ where: { id }, data: { periodExamPreparation } });
  if (!result.count) throw notFound("Kurum bulunamadı.");
  return { id, periodExamPreparation };
}

const RemoveMemberInput = z.object({ action: z.literal("remove"), userId: field.id("Üye seçin.") });
const SetMemberInput = z.object({
  role: z.enum(["OWNER", "MEMBER"], "Geçerli bir üyelik rolü seçin."),
  email: z
    .string("Bu e-postayla kayıtlı bir hesap bulunamadı.")
    .trim()
    .toLowerCase()
    .default(""),
});

/** Gövde: { action: "remove", userId } ya da { email, role: OWNER | MEMBER } (üyelik eklenir ya da rolü değişir). */
export async function changeMembership(institutionId: string, input: unknown) {
  await adminOrThrow();
  const existingInstitution = await prisma.institution.findUnique({ where: { id: institutionId }, select: { id: true } });
  if (!existingInstitution) throw notFound("Kurum bulunamadı.");
  if (z.object({ action: z.literal("remove") }).safeParse(input).success) {
    const { userId } = parse(RemoveMemberInput, input);
    await prisma.institutionMembership.deleteMany({ where: { institutionId, userId } });
    return;
  }
  const { role, email } = parse(SetMemberInput, input);
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, passwordHash: true } });
  if (!user) throw notFound("Bu e-postayla kayıtlı bir hesap bulunamadı.");
  // Şifresi henüz belirlenmemiş hesabın davet bağlantısı başka bir kurumda (onu açan kurumda) durur; o bağlantı
  // ortak şifreyi belirleyeceği için hesap önce etkinleşmeden yeni bir kuruma bağlanmaz
  if (!user.passwordHash) throw conflict("Bu hesap henüz şifresini belirlemedi. Kişi önce davetini kabul etsin, sonra kuruma bağlayın.");
  const membership = { userId: user.id, institutionId };
  // Etüt mesulü üyeliği personel kaydına bağlıdır ve kurum yöneticisinin Personel ekranından açılır; burada
  // OWNER / MEMBER verilince mesul bağı kalkar
  await prisma.institutionMembership.upsert({
    where: { userId_institutionId: membership },
    create: { ...membership, role },
    update: { role, teacherId: null },
  });
}
