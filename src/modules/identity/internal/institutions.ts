import { redirect } from "next/navigation";
import { prisma } from "@/shared/db";
import { forbidden, invalid, notFound, unauthorized } from "@/shared/errors";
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

function institutionNameInput(value: unknown) {
  const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!name || name.length > 120) throw invalid("1–120 karakterlik bir kurum adı girin.");
  return name;
}

export async function createInstitution(nameInput: unknown) {
  await adminOrThrow();
  const name = institutionNameInput(nameInput);
  return prisma.institution.create({ data: { name } });
}

export async function renameInstitution(id: string, nameInput: unknown) {
  await adminOrThrow();
  const name = institutionNameInput(nameInput);
  const result = await prisma.institution.updateMany({ where: { id }, data: { name } });
  if (!result.count) throw notFound("Kurum bulunamadı.");
  return { id, name };
}

export async function changeMembership(institutionId: string, body: Record<string, unknown>) {
  await adminOrThrow();
  const existingInstitution = await prisma.institution.findUnique({ where: { id: institutionId }, select: { id: true } });
  if (!existingInstitution) throw notFound("Kurum bulunamadı.");
  if (body.action === "remove") {
    await prisma.institutionMembership.deleteMany({ where: { institutionId, userId: String(body.userId ?? "") } });
    return;
  }
  if (body.role !== "OWNER" && body.role !== "MEMBER") throw invalid("Geçerli bir üyelik rolü seçin.");
  const email = String(body.email ?? "").trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) throw notFound("Bu e-postayla kayıtlı bir hesap bulunamadı.");
  const membership = { userId: user.id, institutionId };
  await prisma.institutionMembership.upsert({
    where: { userId_institutionId: membership },
    create: { ...membership, role: body.role },
    update: { role: body.role },
  });
}
