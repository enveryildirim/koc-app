import { prisma } from "@/shared/db";
import { notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { TEACHER_ROLE_KEYS } from "../labels";
import { removeMentorAccount, revokeAccessLink, syncAccessLink } from "@/modules/identity/server";
import { setMentorClasses } from "@/modules/enrollment/server";

/** Kurumun öğretmenleri (ada göre), her biri programdaki haftalık ders sayısıyla. `archived`: yalnızca arşivdekiler. */
export async function listTeachers(ownerId: string, opts: { archived?: boolean } = {}) {
  const list = await prisma.teacher.findMany({
    where: { ownerId, archivedAt: opts.archived ? { not: null } : null },
    orderBy: { name: "asc" },
    include: { _count: { select: { slots: true } } },
  });
  return list.map(({ _count, ...t }) => ({ ...t, slotCount: _count.slots }));
}

async function ownedTeacher(ownerId: string, id: string) {
  const t = await prisma.teacher.findFirst({ where: { id, ownerId } });
  if (!t) throw notFound();
  return t;
}

/**
 * Rol gönderilmezse `fallbackRole` kalır (düzenlemede mevcut rol korunur).
 * Etüt mesulünün branşı yoktur: boş kaydedilir. Öğretmende branş isteğe bağlıdır.
 */
const TeacherInput = (fallbackRole: string) =>
  z
    .object({
      name: field.text(200, "Ad soyad gerekli."),
      role: z
        .string("Geçersiz rol.")
        .nullish()
        .transform((r) => r ?? fallbackRole)
        .refine((r) => TEACHER_ROLE_KEYS.includes(r), "Geçersiz rol."),
      branch: field.optText(200),
    })
    .transform((t) => ({ ...t, branch: t.role === "MENTOR" ? "" : t.branch }));

export async function createTeacher(ownerId: string, input: unknown) {
  return prisma.teacher.create({ data: { ownerId, ...parse(TeacherInput("TEACHER"), input) } });
}

export async function updateTeacher(ownerId: string, id: string, input: unknown) {
  const t = await ownedTeacher(ownerId, id);
  const data = parse(TeacherInput(t.role), input);
  await prisma.teacher.update({ where: { id: t.id }, data });
  await syncAccessLink(ownerId, { id: t.id, name: data.name, role: data.role });
  // Öğretmene dönen kişinin etüt mesulü hesabı kapanır (panel yetkisi kalmasın)
  if (data.role !== "MENTOR") await removeMentorAccount(ownerId, t.id);
}

/**
 * Öğretmeni kaldırır. Geçmiş ders oturumu (yoklama) varsa silinmez, arşivlenir: oturumlar ve yoklamalar korunur;
 * programdaki saatleri silinir, sorumlu olduğu derslerden ve etüt mesulü olduğu sınıflardan çıkarılır. Geçmişi yoksa silinir.
 * Her iki durumda giriş linki iptal edilir, etüt mesulünün hesabı bu kurumdan çıkarılır.
 */
export async function deleteTeacher(ownerId: string, id: string) {
  const t = await ownedTeacher(ownerId, id);
  const sessions = await prisma.lessonSession.count({ where: { teacherId: t.id } });
  if (sessions) {
    await setMentorClasses(ownerId, t.id, []);
    await prisma.$transaction([
      prisma.scheduleSlot.deleteMany({ where: { teacherId: t.id } }),
      prisma.course.updateMany({ where: { teacherId: t.id }, data: { teacherId: null } }),
      prisma.teacher.update({ where: { id: t.id }, data: { archivedAt: new Date() } }),
    ]);
  } else {
    await prisma.teacher.delete({ where: { id: t.id } });
  }
  await revokeAccessLink(ownerId, t.id);
  await removeMentorAccount(ownerId, t.id);
  return { archived: sessions > 0, sessions };
}

/** Arşivdeki öğretmeni geri alır (giriş linki yeniden oluşturulmalı; program ve dersler elle atanır). */
export async function restoreTeacher(ownerId: string, id: string) {
  const t = await ownedTeacher(ownerId, id);
  await prisma.teacher.update({ where: { id: t.id }, data: { archivedAt: null } });
}

/** Öğretmen (sayfa için); yoksa veya başka kurumunsa null. */
export async function findTeacher(ownerId: string, id: string) {
  return prisma.teacher.findFirst({ where: { id, ownerId } });
}

/**
 * Öğretmen bu sınıfın bu dersine giriyor mu: programda satırı var ya da dersin sorumlusu.
 * Öğretmen oturumunda yoklama ve işlenen konu yazmadan önce denetlenir.
 */
export async function teachesSubject(ownerId: string, teacherId: string, classroomId: string, subject: string) {
  const [slot, course] = await Promise.all([
    prisma.scheduleSlot.findFirst({ where: { ownerId, teacherId, classroomId, subject }, select: { id: true } }),
    prisma.course.findFirst({ where: { ownerId, teacherId, classroomId, name: subject }, select: { id: true } }),
  ]);
  return !!(slot || course);
}
