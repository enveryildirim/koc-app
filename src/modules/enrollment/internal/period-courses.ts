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
    },
    orderBy: [{ student: { firstName: "asc" } }, { student: { lastName: "asc" } }, { studentId: "asc" }, { subjectId: "asc" }],
  });
  const subjects = new Map<string, (typeof rows)[number]["subject"]>();
  const students = new Map<string, { id: string; name: string; studentNo: string; subjectIds: string[] }>();
  for (const { student, subject } of rows) {
    subjects.set(subject.id, subject);
    const entry = students.get(student.id) ?? { id: student.id, name: fullName(student), studentNo: student.studentNo, subjectIds: [] };
    entry.subjectIds.push(subject.id);
    students.set(student.id, entry);
  }
  return { year: year.year, students: [...students.values()], subjects: [...subjects.values()].sort((a, b) => a.name.localeCompare(b.name, "tr")) };
}
