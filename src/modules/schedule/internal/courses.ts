import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { AppError, conflict, invalid, notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { activeAcademicYear, classPeriodCourses, getClassroom } from "@/modules/enrollment/server";
import { catalogResolver } from "@/modules/catalog/server";
import { COURSE_KIND_KEYS, guessCourseKind } from "../labels";
import type { CourseRow } from "../types";

/*
 * Ders (Course): sınıfın dersi = sınıf + ders kataloğundaki ders (subjectId; ad katalogdaki yazılıştır). (classroomId, name) ve
 * (classroomId, subjectId) tektir: "ilmihal" ile "İlmihal" aynı sınıfta iki ders olamaz.
 * Ders yalnızca Yönetim → Dersler'de açılır (`createCourse`; öğrencilerin dönem derslerinden topluca `addPeriodCourses`). Program satırı ve ek ders var olan derse bağlanır (`parseSlot`).
 * `courseIdFor` yalnızca derse bağlanmamış eski program satırları içindir (`syncCourses`).
 * Ödev ve yıllık plan (sınıf, katalog dersi) taşır; formlarda ad sınıfın derslerinden seçilir.
 */

/** Eski veriler için: sınıf + ders adına karşılık gelen dersin kimliği; yoksa ders oluşturulur (türü addan tahmin edilir). */
export async function courseIdFor(ownerId: string, s: { classroomId: string; subject: string; lessonType: string; teacherId: string }) {
  const kind = guessCourseKind(s.subject, s.lessonType);
  const catalog = await catalogResolver(ownerId);
  const subject = catalog.subject(s.subject, kind);
  const found = await prisma.course.findFirst({
    where: { classroomId: s.classroomId, OR: [{ name: s.subject }, ...(subject ? [{ subjectId: subject.id }] : [])] },
  });
  if (found) return found.id;
  await catalog.flush();
  const c = await prisma.course.create({
    data: { ownerId, classroomId: s.classroomId, name: subject?.name ?? s.subject, subjectId: subject?.id ?? null, kind, teacherId: s.teacherId },
  });
  return c.id;
}

/** Sınıfta aynı derse (katalog dersi ya da ad) karşılık gelen başka ders (arşivdekiler dahil); yoksa null. */
function sameCourse(classroomId: string, subject: { id: string; name: string }, exceptId?: string, db: Prisma.TransactionClient = prisma) {
  return db.course.findFirst({
    where: { classroomId, OR: [{ subjectId: subject.id }, { name: subject.name }], ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true, archivedAt: true },
  });
}

/**
 * Derse bağlı olmayan program satırlarını derslere bağlar (eski veriler için). Normal (GRUP) satırlar önce işlenir;
 * böylece aynı adlı etüt satırı dersin türünü belirlemez. Bağlanan satır sayısını döndürür.
 */
export async function syncCourses(ownerId: string) {
  const loose = await prisma.scheduleSlot.findMany({ where: { ownerId, courseId: null }, orderBy: [{ lessonType: "desc" }] });
  // "OZEL" > "GRUP" > "ETUT" (desc): etüt satırları en sona kalır
  for (const sl of loose) {
    const courseId = await courseIdFor(ownerId, sl);
    await prisma.scheduleSlot.update({ where: { id: sl.id }, data: { courseId } });
  }
  return loose.length;
}

function minutes(a: string, b: string) {
  const [ah, am] = a.split(":").map(Number);
  const [bh, bm] = b.split(":").map(Number);
  return Math.max(0, bh * 60 + bm - (ah * 60 + am));
}

/** `archived`: yalnızca arşivdeki dersler (varsayılan: arşivdekiler hariç). */
export type CourseFilter = { classroomId?: string; teacherId?: string; archived?: boolean; academicYearId?: string | null };

/** Dersler (sınıf ve ders adına göre, Türkçe sıralı), sorumlusu ve programdaki haftalık yüküyle. */
export async function listCourses(ownerId: string, f: CourseFilter = {}): Promise<(CourseRow & { classroomName: string })[]> {
  const { archived, academicYearId, ...where } = f;
  const yearId = academicYearId === undefined && !f.classroomId ? (await activeAcademicYear(ownerId))?.id ?? null : academicYearId;
  const list = await prisma.course.findMany({
    // Arşivdeki sınıfın dersleri tek tek arşivlenmez; sınıfla birlikte gizlenir
    where: { ownerId, ...where, archivedAt: archived ? { not: null } : null, classroom: { archivedAt: null, academicYearId: yearId } },
    include: { teacher: { select: { name: true, role: true } }, classroom: { select: { name: true } }, slots: { select: { startTime: true, endTime: true } } },
  });
  // Türkçe sıralama (SQLite "İ", "Ş" gibi harfleri sona atar)
  list.sort((a, b) => a.classroom.name.localeCompare(b.classroom.name, "tr") || a.name.localeCompare(b.name, "tr"));
  return list.map((c) => ({
    id: c.id,
    classroomId: c.classroomId,
    classroomName: c.classroom.name,
    name: c.name,
    kind: c.kind,
    teacherId: c.teacherId,
    teacherName: c.teacher?.name ?? null,
    teacherRole: c.teacher?.role ?? null,
    external: c.external,
    createdAt: c.createdAt.toISOString(),
    archivedAt: c.archivedAt?.toISOString() ?? null,
    slotCount: c.slots.length,
    weeklyMinutes: c.slots.reduce((s, x) => s + minutes(x.startTime, x.endTime), 0),
  }));
}

async function ownedCourse(ownerId: string, id: string, db: Prisma.TransactionClient = prisma) {
  const c = await db.course.findFirst({ where: { id, ownerId } });
  if (!c) throw notFound("Ders bulunamadı.");
  return c;
}

async function checkTeacher(ownerId: string, teacherId: string | null, db: Prisma.TransactionClient = prisma) {
  if (!teacherId) return;
  const t = await db.teacher.findFirst({ where: { id: teacherId, ownerId, archivedAt: null }, select: { id: true } });
  if (!t) throw invalid("Öğretmen bulunamadı.");
}

const courseName = z
  .string("Ders adı gerekli.")
  .transform((n) => n.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(1, "Ders adı gerekli.").max(60, "Ders adı en fazla 60 karakter olabilir."));
const courseKind = z.string("Geçersiz ders türü.").refine((k) => COURSE_KIND_KEYS.includes(k), "Geçersiz ders türü.");

const CourseCreateInput = z.object({
  classroomId: field.id("Sınıf bulunamadı."),
  name: courseName,
  kind: courseKind.default("SCHOOL"),
  teacherId: field.optId(),
  external: z.boolean().default(false),
});

/** Yalnızca gönderilen alanlar değişir; `teacherId: null` ya da "" sorumluyu kaldırır. */
const CourseUpdateInput = z.object({
  name: courseName.optional(),
  kind: courseKind.optional(),
  teacherId: z
    .string()
    .nullish()
    .transform((v) => (v === undefined ? undefined : v || null)),
  external: z.boolean().optional(),
});

/** Yeni ders. Gövde: { classroomId, name, kind, teacherId?, external? } */
export async function createCourse(ownerId: string, input: unknown) {
  const f = parse(CourseCreateInput, input);
  const { classroomId } = f;
  await getClassroom(ownerId, classroomId).catch((e) => {
    if (e instanceof AppError && e.kind === "not_found") throw invalid("Sınıf bulunamadı.");
    throw e;
  });
  await checkTeacher(ownerId, f.teacherId);
  const catalog = await catalogResolver(ownerId);
  const subject = catalog.subject(f.name, f.kind);
  if (!subject) throw invalid("Ders adı gerekli.");
  const same = await sameCourse(classroomId, subject);
  if (same && !same.archivedAt) throw conflict(`Bu sınıfta ${subject.name} dersi zaten var.`);
  if (same) {
    // Arşivdeki aynı ders geri alınır: eski değerlendirmeler ve notlar yeniden derse bağlı görünür
    return prisma.course.update({
      where: { id: same.id },
      data: { archivedAt: null, kind: f.kind, teacherId: f.teacherId, external: f.external },
    });
  }
  await catalog.flush();
  return prisma.course.create({
    data: { ownerId, classroomId, name: subject.name, subjectId: subject.id, kind: f.kind, teacherId: f.teacherId, external: f.external },
  });
}

const PeriodCoursesInput = z.object({
  classroomId: field.id("Sınıf bulunamadı."),
  subjectIds: z.array(z.string()).min(1, "En az bir ders seçin.").max(200, "Çok fazla ders seçildi."),
});

/**
 * Sınıftaki öğrencilerin dönem derslerinden seçilenleri sınıfa ekler. Sınıfta zaten olan ders atlanır, arşivdeki geri alınır.
 * Öğrencinin dönem dersleri, kredisi ve hazırlığı değişmez.
 */
export async function addPeriodCourses(ownerId: string, input: unknown) {
  const { classroomId, subjectIds } = parse(PeriodCoursesInput, input);
  const offered = new Map((await classPeriodCourses(ownerId, classroomId))?.subjects.map((s) => [s.id, s]));
  const chosen = [...new Set(subjectIds)].map((id) => {
    const subject = offered.get(id);
    if (!subject) throw invalid("Seçilen ders bu sınıfın dönem derslerinde yok. Sayfayı yenileyip yeniden seçin.");
    return subject;
  });
  return prisma.$transaction(async (tx) => {
    const ids: string[] = [];
    for (const subject of chosen) {
      const same = await sameCourse(classroomId, subject, undefined, tx);
      if (same && !same.archivedAt) continue;
      const course = same
        ? await tx.course.update({ where: { id: same.id }, data: { archivedAt: null } })
        : await tx.course.create({ data: { ownerId, classroomId, name: subject.name, subjectId: subject.id, kind: subject.kind } });
      ids.push(course.id);
    }
    return { ids };
  });
}

/**
 * Dersi günceller (ad, tür, sorumlu, dışarıda). Ad değişirse sınıfın dersi katalogdaki başka bir derse geçer (katalogda yoksa
 * açılır) ve programdaki satırların ders adı da değişir; geçmiş yoklama oturumlarındaki ad olduğu gibi kalır.
 * Geçiş olduysa `switched` döner: çağıran, sınıfın o dersteki ödev ve planlarını da taşıtır (homework, planning).
 * Dersin adının yazılışını her yerde düzeltmek katalogdan yapılır.
 */
export async function updateCourse(ownerId: string, id: string, input: unknown, tx: Prisma.TransactionClient) {
  const c = await ownedCourse(ownerId, id, tx);
  const f = parse(CourseUpdateInput, input);
  if (f.teacherId !== undefined) await checkTeacher(ownerId, f.teacherId, tx);
  const { name, ...rest } = f;
  const data: typeof rest & { name?: string; subjectId?: string } = rest;
  if (name && name !== c.name) {
    const catalog = await catalogResolver(ownerId, tx);
    const subject = catalog.subject(name, f.kind ?? c.kind);
    if (!subject) throw invalid("Ders adı gerekli.");
    if (subject.id !== c.subjectId || subject.name !== c.name) {
      const same = await sameCourse(c.classroomId, subject, c.id, tx);
      if (same) throw conflict(same.archivedAt ? `Bu sınıfta arşivde bir ${subject.name} dersi var. Dersi yeniden ekleyerek onu geri alın.` : `Bu sınıfta ${subject.name} dersi zaten var.`);
      await catalog.flush();
      data.name = subject.name;
      data.subjectId = subject.id;
    }
  }
  await tx.course.update({ where: { id: c.id }, data });
  if (data.name) await tx.scheduleSlot.updateMany({ where: { courseId: c.id }, data: { subject: data.name } });
  const switched =
    data.subjectId && data.name ? { classroomId: c.classroomId, from: { id: c.subjectId, name: c.name }, to: { id: data.subjectId, name: data.name } } : null;
  return { switched };
}

/**
 * Dersi kaldırır. Programda satırı olan ders kaldırılamaz (önce programdan çıkarılmalı).
 * `keepHistory`: dersin değerlendirmeleri var (assessment modülü sayar, çağıran route bildirir); ders silinmez, arşivlenir.
 */
export async function deleteCourse(ownerId: string, id: string, opts: { keepHistory?: boolean } = {}, tx: Prisma.TransactionClient = prisma) {
  const c = await ownedCourse(ownerId, id, tx);
  const n = await tx.scheduleSlot.count({ where: { courseId: c.id } });
  if (n > 0) throw conflict(`Bu dersin programda ${n} saati var. Önce programdan kaldırın.`);
  if (opts.keepHistory) await tx.course.update({ where: { id: c.id }, data: { archivedAt: new Date() } });
  else await tx.course.delete({ where: { id: c.id } });
  return { archived: !!opts.keepHistory };
}

/** Arşivdeki dersi geri alır. */
export async function restoreCourse(ownerId: string, id: string) {
  const c = await ownedCourse(ownerId, id);
  await prisma.course.update({ where: { id: c.id }, data: { archivedAt: null } });
}

/** Arşivlenen sınıfın programdaki saatleri silinir (geçmiş oturumlar kalır; oturumun program bağı boşalır). */
export async function removeClassroomSlots(ownerId: string, classroomId: string, tx: Prisma.TransactionClient = prisma) {
  await tx.scheduleSlot.deleteMany({ where: { ownerId, classroomId } });
}

/** Ders (sınıf adı ve sorumlusuyla); yoksa / başka kurumunsa null. */
export async function findCourse(ownerId: string, id: string) {
  return prisma.course.findFirst({
    where: { id, ownerId },
    include: { classroom: { select: { id: true, name: true } }, teacher: { select: { id: true, name: true } } },
  });
}

/** Öğretmenin dersleri: sorumlusu olduğu ya da programda girdiği dersler (dışarıda alınanlar dahil). */
export async function coursesForTeacher(ownerId: string, teacherId: string) {
  const all = await listCourses(ownerId);
  const viaSlots = new Set(
    (await prisma.scheduleSlot.findMany({ where: { ownerId, teacherId, courseId: { not: null } }, select: { courseId: true } })).flatMap((s) => (s.courseId ? [s.courseId] : [])),
  );
  return all.filter((c) => c.teacherId === teacherId || viaSlots.has(c.id));
}
