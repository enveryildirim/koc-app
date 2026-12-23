import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { notFound } from "@/shared/errors";
import { fullName } from "../names";

type PeriodDb = Pick<Prisma.TransactionClient, "academicYear" | "studentPeriodCourse">;

export async function periodCourseScopes(ownerId: string) {
  const rows = await prisma.studentPeriodCourse.findMany({
    where: { academicYear: { ownerId }, student: { ownerId }, subject: { ownerId } },
    distinct: ["academicYearId", "term"],
    select: { academicYearId: true, term: true, academicYear: { select: { year: true, active: true } } },
    orderBy: [{ academicYear: { year: "desc" } }, { term: "desc" }],
  });
  return rows.map(({ academicYear, ...row }) => ({ ...row, ...academicYear }));
}

/**
 * Şu anki kayıt dönemi: etkin eğitim yılının en son dönemi; etkin yılda dönemlik ders yoksa en son kayıt dönemi.
 * `requested` ("<yıl id>:<dönem>") verilir ve kayıtlıysa o dönem seçilir. Dönemlik ders yoksa null.
 */
export async function currentPeriodScope(ownerId: string, requested?: string) {
  const scopes = await periodCourseScopes(ownerId);
  const key = (scope: (typeof scopes)[number]) => `${scope.academicYearId}:${scope.term}`;
  const scope = scopes.find((s) => key(s) === requested) ?? scopes.find((s) => s.active) ?? scopes[0] ?? null;
  return { scope, scopes: scopes.map((s) => ({ ...s, key: key(s) })) };
}

export function studentPeriodCourses(ownerId: string, studentId: string) {
  return prisma.studentPeriodCourse.findMany({
    where: { studentId, student: { ownerId }, academicYear: { ownerId }, subject: { ownerId } },
    include: { academicYear: { select: { year: true } }, subject: { select: { name: true, code: true } } },
    orderBy: [{ academicYear: { year: "desc" } }, { term: "desc" }, { subject: { name: "asc" } }],
  });
}

export async function periodCourseRoster(ownerId: string, academicYearId: string, term: number, db: PeriodDb = prisma) {
  const year = await db.academicYear.findFirst({ where: { id: academicYearId, ownerId }, select: { year: true } });
  if (!year) throw notFound("Eğitim yılı bulunamadı.");
  const rows = await db.studentPeriodCourse.findMany({
    where: { academicYearId, term, student: { ownerId }, subject: { ownerId } },
    select: {
      student: { select: { id: true, studentNo: true, firstName: true, lastName: true } },
      subject: { select: { id: true, name: true, code: true } },
      credit: true, category: true,
    },
    orderBy: [{ student: { firstName: "asc" } }, { student: { lastName: "asc" } }, { studentId: "asc" }, { subjectId: "asc" }],
  });
  const subjects = new Map<string, (typeof rows)[number]["subject"] & { credit: number | null; category: string }>();
  const students = new Map<string, { id: string; name: string; studentNo: string; subjectIds: string[] }>();
  for (const { student, subject, credit, category } of rows) {
    if (!subjects.has(subject.id)) subjects.set(subject.id, { ...subject, credit, category });
    const entry = students.get(student.id) ?? { id: student.id, name: fullName(student), studentNo: student.studentNo, subjectIds: [] };
    entry.subjectIds.push(subject.id);
    students.set(student.id, entry);
  }
  return { year: year.year, students: [...students.values()], subjects: [...subjects.values()].sort((a, b) => a.name.localeCompare(b.name, "tr")) };
}

/**
 * Sınıftaki öğrencilerin (ana sınıf + ek üyelik) şu anki kayıt dönemindeki dersleri, en çok alınandan başlayarak.
 * Sınıf etkin eğitim yılının açık sınıfı değilse ya da etkin yılda dönemlik ders yoksa null: eski yılın dersleri önerilmez.
 */
export async function classPeriodCourses(ownerId: string, classroomId: string) {
  const [{ scope }, classroom] = await Promise.all([
    currentPeriodScope(ownerId),
    prisma.classroom.findFirst({ where: { id: classroomId, ownerId, archivedAt: null }, select: { academicYearId: true } }),
  ]);
  if (!scope?.active || classroom?.academicYearId !== scope.academicYearId) return null;
  const rows = await prisma.studentPeriodCourse.findMany({
    where: {
      academicYearId: scope.academicYearId, term: scope.term, subject: { ownerId },
      student: { ownerId, OR: [{ classroomId }, { memberships: { some: { classroomId } } }] },
    },
    select: { subject: { select: { id: true, name: true, kind: true } } },
  });
  const subjects = new Map<string, { id: string; name: string; kind: string; students: number }>();
  for (const { subject } of rows) {
    const entry = subjects.get(subject.id) ?? { ...subject, students: 0 };
    entry.students += 1;
    subjects.set(subject.id, entry);
  }
  return {
    year: scope.year, term: scope.term,
    subjects: [...subjects.values()].sort((a, b) => b.students - a.students || a.name.localeCompare(b.name, "tr")),
  };
}

/** Öğrencinin resmî sınav oturumları (AÖL sınav giriş belgesinden), yeniden eskiye. */
export async function studentExamSessions(ownerId: string, studentId: string) {
  const rows = await prisma.studentExamSession.findMany({
    where: { studentId, student: { ownerId }, academicYear: { ownerId } },
    include: { academicYear: { select: { year: true } } },
    orderBy: [{ academicYear: { year: "desc" } }, { term: "desc" }, { session: "asc" }],
  });
  return rows.map(({ courses, ...row }) => {
    let list: { code: string; name: string }[] = [];
    try { list = JSON.parse(courses); } catch { /* bozuk kayıt: ders listesi boş */ }
    return { ...row, courses: Array.isArray(list) ? list : [] };
  });
}
