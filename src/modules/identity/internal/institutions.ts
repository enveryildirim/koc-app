import { redirect } from "next/navigation";
import { prisma } from "@/shared/db";
import { conflict, forbidden, invalid, notFound, unauthorized } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { featureOverrides, INSTITUTION_TYPES, isCapability, parseFeatures, toInstitutionType, type Features } from "../institution-types";
import { passwordSetElsewhere, PASSWORD_ELSEWHERE } from "./access-policy";
import { createSession, getSession } from "./session";

export async function switchInstitution(institutionId: string) {
  const session = await getSession();
  if (!session?.account) throw unauthorized();
  const institution = session.institutions.find((choice) => choice.id === institutionId);
  if (!institution) throw forbidden("Bu kuruma üyeliğiniz yok.");
  await createSession(session.account.id, session.version, institution.id);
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
  const [groups, institutions] = await Promise.all([
    prisma.institutionGroup.findMany({ orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, name: true } }),
    prisma.institution.findMany({
      orderBy: [{ name: "asc" }, { id: "asc" }],
      include: { memberships: { orderBy: { createdAt: "asc" }, include: { user: { select: { id: true, name: true, email: true, passwordUnitId: true } } } } },
    }),
  ]);
  return {
    groups,
    institutions: institutions.map(({ features, type, memberships, ...institution }) => ({
      ...institution,
      memberships: memberships.map(({ role, user: { passwordUnitId, ...user } }) => ({
        role, user, passwordElsewhere: passwordSetElsewhere({ passwordUnitId }, institution.id),
      })),
      type: toInstitutionType(type),
      features: parseFeatures(features),
    })),
  };
}

const nameInput = (message: string) => z
  .string(message)
  .transform((n) => n.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(1, message).max(120, message));
const INSTITUTION_NAME_MSG = "1–120 karakterlik bir kurum adı girin.";
const InstitutionInput = z.object({ name: nameInput(INSTITUTION_NAME_MSG) });
const InstitutionTypeInput = z.enum(INSTITUTION_TYPES, "Geçerli bir birim türü seçin.");

/** Gövde: { name } */
export async function createInstitutionGroup(input: unknown) {
  await adminOrThrow();
  const { name } = parse(InstitutionInput, input ?? {});
  return prisma.institutionGroup.create({ data: { name }, select: { id: true, name: true } });
}

/** Gövde: { name } */
export async function renameInstitutionGroup(id: string, input: unknown) {
  await adminOrThrow();
  const { name } = parse(InstitutionInput, input ?? {});
  const result = await prisma.institutionGroup.updateMany({ where: { id }, data: { name } });
  if (!result.count) throw notFound("Kurum bulunamadı.");
  return { id, name };
}

/** Yalnızca birimi olmayan kurum silinir (yanlış açılan kurum için). Birimler ve verileri bu yoldan silinmez. */
export async function deleteInstitutionGroup(id: string) {
  await adminOrThrow();
  const group = await prisma.institutionGroup.findUnique({ where: { id }, select: { _count: { select: { institutions: true } } } });
  if (!group) throw notFound("Kurum bulunamadı.");
  if (group._count.institutions) throw conflict("Bu kurumun birimleri var. Birimi olan kurum silinemez.");
  await prisma.institutionGroup.delete({ where: { id } });
}

const NewUnitInput = z.object({ name: nameInput("1–120 karakterlik bir birim adı girin."), type: InstitutionTypeInput });

/**
 * Kuruma yeni birim açar. Kurumun diğer birimlerindeki yöneticiler (OWNER) yeni birime de yönetici olarak eklenir;
 * platform yöneticisi üyelikleri sonradan değiştirebilir. Gövde: { name, type }
 */
export async function addInstitutionToGroup(groupId: string, input: unknown) {
  await adminOrThrow();
  const { name, type } = parse(NewUnitInput, input ?? {});
  return prisma.$transaction(async (tx) => {
    const group = await tx.institutionGroup.findUnique({
      where: { id: groupId },
      select: { institutions: { select: { memberships: { where: { role: "OWNER" }, select: { userId: true } } } } },
    });
    if (!group) throw notFound("Kurum bulunamadı.");
    const owners = [...new Set(group.institutions.flatMap((institution) => institution.memberships.map((m) => m.userId)))];
    const institution = await tx.institution.create({ data: { name, groupId, type }, select: { id: true } });
    if (owners.length) {
      await tx.institutionMembership.createMany({ data: owners.map((userId) => ({ userId, institutionId: institution.id, role: "OWNER" })) });
    }
    return { id: institution.id, owners: owners.length };
  });
}

const InstitutionUpdate = z.object({
  name: nameInput(INSTITUTION_NAME_MSG).optional(),
  type: InstitutionTypeInput.optional(),
  features: z.record(z.string(), z.boolean("Yetenek açık ya da kapalı olmalı.")).optional(),
});

/**
 * Birimin adı, türü ve yetenek ayarı; yalnızca gönderilen alanlar değişir. Gövde: { name?, type?, features? }
 * Birim açıldığı kurumda kalır; başka kuruma taşıma yoktur.
 * - `type`: yalnızca türü yazar; veri silinmez, taşınmaz, yetenek ayarı olduğu gibi kalır.
 * - `features`: { yetenek: açık mı }; türün varsayılanından farklı olanlar saklanır, gönderilmeyenlerde mevcut ayar kalır.
 */
export async function updateInstitution(id: string, input: unknown) {
  await adminOrThrow();
  const data = parse(InstitutionUpdate, input ?? {});
  const current = await prisma.institution.findUnique({ where: { id }, select: { type: true, features: true } });
  if (!current) throw notFound("Kurum bulunamadı.");
  const type = data.type ?? toInstitutionType(current.type);
  let features: string | undefined;
  if (data.features) {
    const unknown = Object.keys(data.features).find((key) => !isCapability(key));
    if (unknown) throw invalid(`Bilinmeyen yetenek: ${unknown}`);
    features = JSON.stringify(featureOverrides(type, parseFeatures(current.features), data.features as Features));
  }
  await prisma.institution.update({ where: { id }, data: { name: data.name, type: data.type, features } });
  return { id };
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
  // OWNER / MEMBER verilince mesul bağı ve birimin şifre yönetimi (mentors.ts > managesPassword) kalkar
  await prisma.$transaction(async (tx) => {
    const current = await tx.institutionMembership.findUnique({ where: { userId_institutionId: membership }, select: { role: true } });
    await tx.institutionMembership.upsert({
      where: { userId_institutionId: membership },
      create: { ...membership, role },
      update: { role, teacherId: null, managesPassword: false },
    });
    // Yönetici olmayanın onayladığı yapay zekâ bağlantıları silinir: kişi yeniden yönetici olursa kendiliğinden canlanmasın
    if (role !== "OWNER") await tx.mcpOAuthGrant.deleteMany({ where: { userId: user.id, ownerId: institutionId } });
    // Yeni yetki veriliyorsa (yetki düşürülürken değil) şifreyi başka birim belirlemiş olmamalı. Yazdıktan sonra okunur:
    // o birim aynı anda şifre belirletiyorsa ikisinden biri geri alınır (mentors.ts > acceptInvite)
    if (current && (role === "MEMBER" || current.role === "OWNER")) return;
    const account = await tx.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordUnitId: true } });
    if (passwordSetElsewhere(account, institutionId)) throw conflict(PASSWORD_ELSEWHERE);
  });
}
