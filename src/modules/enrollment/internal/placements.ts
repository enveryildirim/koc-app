import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { ymd } from "@/shared/date";

export async function changePlacement(
  tx: Prisma.TransactionClient, studentId: string, classroomId: string | null,
  previousId: string | null, kind: "MAIN" | "EXTRA",
) {
  if (classroomId === previousId) return;
  const ids = [...new Set([classroomId, previousId].filter((id): id is string => id !== null))];
  const classes = await tx.classroom.findMany({
    where: { id: { in: ids } },
    select: { id: true, academicYear: { select: { startsOn: true, endsOn: true } } },
  });
  const from = classes.find((c) => c.id === previousId)?.academicYear;
  const to = classes.find((c) => c.id === classroomId)?.academicYear;
  const day = ymd();
  if (from && previousId && day <= from.endsOn) {
    const endsOn = day < from.startsOn ? from.startsOn : day;
    const where = { studentId, classroomId: previousId, kind, endsOn: null };
    await tx.studentPlacement.deleteMany({ where: { ...where, startsOn: { gte: endsOn } } });
    await tx.studentPlacement.updateMany({ where, data: { endsOn } });
  }
  if (to && classroomId && day <= to.endsOn) {
    await tx.studentPlacement.create({ data: { studentId, classroomId, kind, startsOn: day < to.startsOn ? to.startsOn : day } });
  }
}

/** Sınav vb. için bugünkü sınıf yerine belirtilen günde geçerli ana sınıfı bulur. */
export async function mainClassroomsByDate(ownerId: string, studentIds: string[], days: string[]) {
  const sorted = [...new Set(days)].sort();
  if (!sorted.length || !studentIds.length) return () => null;
  const [first] = sorted;
  const last = sorted[sorted.length - 1];
  const placements = await prisma.studentPlacement.findMany({
    where: {
      studentId: { in: [...new Set(studentIds)] }, kind: "MAIN",
      classroom: { ownerId, academicYear: { startsOn: { lte: last }, endsOn: { gte: first } } },
      startsOn: { lte: last }, OR: [{ endsOn: null }, { endsOn: { gt: first } }],
    },
    select: {
      studentId: true, classroomId: true, startsOn: true, endsOn: true,
      classroom: { select: { name: true, academicYear: { select: { startsOn: true, endsOn: true } } } },
    },
    orderBy: { startsOn: "desc" },
  });
  const byStudent = new Map<string, typeof placements>();
  for (const placement of placements) {
    const list = byStudent.get(placement.studentId) ?? [];
    list.push(placement);
    byStudent.set(placement.studentId, list);
  }
  return (studentId: string, day: string) => {
    const row = byStudent.get(studentId)?.find((p) => p.startsOn <= day && (!p.endsOn || day < p.endsOn) &&
      p.classroom.academicYear && p.classroom.academicYear.startsOn <= day && day <= p.classroom.academicYear.endsOn);
    return row ? { id: row.classroomId, name: row.classroom.name } : null;
  };
}

/** Sınav sonuçlarını ana sınıf ve ek üyelik gruplarına dağıtmak için belirtilen günde öğrencinin tüm sınıflarını bulur. */
export async function studentClassroomsByDate(ownerId: string, studentIds: string[], days: string[]) {
  const uniqueIds = [...new Set(studentIds)];
  const sorted = [...new Set(days)].sort();
  if (!sorted.length || !uniqueIds.length) return () => new Set<string>();
  const [first] = sorted;
  const last = sorted[sorted.length - 1];
  const [placements, students] = await Promise.all([
    prisma.studentPlacement.findMany({
      where: {
        studentId: { in: uniqueIds },
        classroom: { ownerId, academicYear: { startsOn: { lte: last }, endsOn: { gte: first } } },
        startsOn: { lte: last }, OR: [{ endsOn: null }, { endsOn: { gt: first } }],
      },
      select: {
        studentId: true, classroomId: true, startsOn: true, endsOn: true,
        classroom: { select: { academicYear: { select: { startsOn: true, endsOn: true } } } },
      },
    }),
    // Yıl kaydı olmayan eski sınıflarda ana sınıf ve ek üyelikler doğrudan tutulur.
    prisma.student.findMany({
      where: { ownerId, id: { in: uniqueIds } },
      select: {
        id: true,
        classroomId: true,
        classroom: { select: { academicYearId: true } },
        memberships: { select: { classroomId: true, classroom: { select: { academicYearId: true } } } },
      },
    }),
  ]);
  const byStudent = new Map<string, typeof placements>();
  for (const placement of placements) {
    const list = byStudent.get(placement.studentId) ?? [];
    list.push(placement);
    byStudent.set(placement.studentId, list);
  }
  const legacyByStudent = new Map<string, Set<string>>();
  for (const student of students) {
    const legacy = new Set<string>();
    if (student.classroomId && student.classroom?.academicYearId === null) legacy.add(student.classroomId);
    for (const membership of student.memberships) {
      if (membership.classroom.academicYearId === null) legacy.add(membership.classroomId);
    }
    if (legacy.size) legacyByStudent.set(student.id, legacy);
  }
  return (studentId: string, day: string) => {
    const out = new Set<string>(legacyByStudent.get(studentId));
    for (const p of byStudent.get(studentId) ?? []) {
      if (p.startsOn <= day && (!p.endsOn || day < p.endsOn) &&
        p.classroom.academicYear && p.classroom.academicYear.startsOn <= day && day <= p.classroom.academicYear.endsOn) {
        out.add(p.classroomId);
      }
    }
    return out;
  };
}

/** Belirli bir gündeki sınıf listesi. Yıl kaydı olmayan eski sınıflar mevcut üyeliklerini kullanır. */
export async function classRosterOn(ownerId: string, classroomIds: string[], day: string, includeExtras = true) {
  if (!classroomIds.length) return [];
  const classes = await prisma.classroom.findMany({ where: { ownerId, id: { in: classroomIds } }, select: { id: true, academicYearId: true } });
  const legacy = classes.filter((c) => !c.academicYearId).map((c) => c.id);
  const placements = await prisma.studentPlacement.findMany({
    where: {
      classroomId: { in: classes.filter((c) => c.academicYearId).map((c) => c.id) }, kind: includeExtras ? undefined : "MAIN",
      classroom: { academicYear: { startsOn: { lte: day }, endsOn: { gte: day } } },
      startsOn: { lte: day }, OR: [{ endsOn: null }, { endsOn: { gt: day } }],
    },
    select: { studentId: true },
  });
  return prisma.student.findMany({
    where: { ownerId, OR: [
      { id: { in: [...new Set(placements.map((p) => p.studentId))] } },
      { classroomId: { in: legacy } },
      ...(includeExtras && legacy.length ? [{ memberships: { some: { classroomId: { in: legacy } } } }] : []),
    ] },
    include: { classroom: true },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
  });
}
