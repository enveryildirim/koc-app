import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { conflict, invalid, notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { ymd } from "@/shared/date";
import { nextLevelName, promotedClassName } from "../academicYear";

type YearDb = Pick<Prisma.TransactionClient, "academicYear">;

export function activeAcademicYear(ownerId: string, db: YearDb = prisma) {
  return db.academicYear.findFirst({ where: { ownerId, active: true } });
}

export function listAcademicYears(ownerId: string) {
  return prisma.academicYear.findMany({ where: { ownerId }, orderBy: { year: "desc" } });
}

export function academicYearForDate(ownerId: string, date: string) {
  return prisma.academicYear.findFirst({ where: { ownerId, startsOn: { lte: date }, endsOn: { gte: date } } });
}

export function academicYearByNumber(ownerId: string, year: number, db: YearDb = prisma) {
  return db.academicYear.findUnique({ where: { ownerId_year: { ownerId, year } } });
}

const AcademicYearInput = z.object({
  year: field.int(2000, 2099, "Eğitim yılını seçin."),
  startsOn: field.ymd("Geçerli bir başlangıç tarihi girin."),
  endsOn: field.ymd("Geçerli bir bitiş tarihi girin."),
}).refine((v) => v.startsOn < v.endsOn, "Bitiş tarihi başlangıçtan sonra olmalı.")
  .refine((v) => Number(v.startsOn.slice(0, 4)) === v.year && Number(v.endsOn.slice(0, 4)) <= v.year + 1,
    "Başlangıç, seçilen yılda olmalı ve bitiş bir sonraki takvim yılını aşmamalı.");

export async function createAcademicYear(ownerId: string, input: unknown) {
  const data = parse(AcademicYearInput, input);
  return prisma.$transaction(async (tx) => {
    const overlapping = await tx.academicYear.findFirst({
      where: { ownerId, startsOn: { lte: data.endsOn }, endsOn: { gte: data.startsOn } },
    });
    if (overlapping) throw conflict("Bu tarih aralığı başka bir eğitim yılıyla çakışıyor.");
    return tx.academicYear.create({ data: { ownerId, ...data } });
  });
}

async function ownedYear(ownerId: string, id: string, db: YearDb = prisma) {
  const year = await db.academicYear.findFirst({ where: { ownerId, id } });
  if (!year) throw notFound("Eğitim yılı bulunamadı.");
  return year;
}

/** Sınıf veya aktarım kararı içeren taslaklar ve kullanılmış yıllar korunur. */
export async function academicYearDeletionBlocker(ownerId: string, id: string, db: YearDb = prisma) {
  const [year, active] = await Promise.all([
    db.academicYear.findFirst({
      where: { ownerId, id },
      select: { active: true, startsOn: true, _count: { select: { classrooms: true, transferExclusions: true, periodCourses: true } } },
    }),
    activeAcademicYear(ownerId, db),
  ]);
  if (!year) throw notFound("Eğitim yılı bulunamadı.");
  if (year.active || (active && year.startsOn <= active.endsOn)) return "Aktif veya geçmiş eğitim yılı silinemez.";
  if (year._count.classrooms) return "Sınıfı olan eğitim yılı silinemez. Arşivdeki sınıflar da buna dahildir.";
  if (year._count.periodCourses) return "Dönemlik ders kaydı olan eğitim yılı silinemez.";
  if (year._count.transferExclusions) return "Aktarım kararı kaydedilmiş eğitim yılı silinemez.";
  return null;
}

export async function deleteAcademicYear(ownerId: string, id: string) {
  await prisma.$transaction(async (tx) => {
    const blocker = await academicYearDeletionBlocker(ownerId, id, tx);
    if (blocker) throw conflict(blocker);
    await tx.academicYear.delete({ where: { id, ownerId, active: false } });
  });
}

async function draftTarget(ownerId: string, sourceId: string, targetId: string, db: YearDb = prisma) {
  const [source, target] = await Promise.all([
    activeAcademicYear(ownerId, db),
    ownedYear(ownerId, targetId, db),
  ]);
  if (!source || source.id !== sourceId || target.active || target.startsOn <= source.endsOn) {
    throw conflict("Öğrenci aktarımı, aktif yıldan sonraki bir eğitim yılına yapılabilir.");
  }
  return { source, target };
}

/**
 * Yeni yıl için önerilen sınıf adı. Seviye geçiş kararı varsa (dahili ders) kalan öğrenci aynı adlı gruba, geçen bir üst
 * seviyeye önerilir; karar yoksa sınıf adındaki düzey bir artar.
 */
function proposedClassName(name: string, level: string, decision: string | undefined) {
  if (decision === "REPEAT") return name;
  const promoted = promotedClassName(name, level);
  if (decision === "PASS" && promoted === name) return nextLevelName(name) ?? name;
  return promoted;
}

/** Aktif yılın güncel öğrenci ve grup listesi üzerinden yeni yıl için düzenlenebilir öneri. */
export async function previewAcademicYearTransfer(ownerId: string, sourceId: string, targetId: string) {
  await draftTarget(ownerId, sourceId, targetId);
  const [students, classrooms, placements, exclusions, decisions] = await Promise.all([
    prisma.student.findMany({
      where: { ownerId, OR: [
        { classroom: { academicYearId: sourceId } },
        { memberships: { some: { classroom: { academicYearId: sourceId } } } },
      ] },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      select: { id: true, studentNo: true, firstName: true, lastName: true, classroom: { select: { name: true, level: true } },
        memberships: { where: { classroom: { academicYearId: sourceId } }, select: { classroom: { select: { name: true } } } } },
    }),
    prisma.classroom.findMany({
      where: { ownerId, academicYearId: targetId, archivedAt: null },
      select: { id: true, name: true, level: true },
      orderBy: { name: "asc" },
    }),
    prisma.studentPlacement.findMany({
      where: { classroom: { ownerId, academicYearId: targetId }, endsOn: null },
      select: { studentId: true, classroomId: true, kind: true },
    }),
    prisma.academicYearExclusion.findMany({ where: { academicYearId: targetId }, select: { studentId: true } }),
    prisma.levelDecision.findMany({ where: { ownerId, academicYearId: sourceId }, select: { studentId: true, decision: true } }),
  ]);
  const decided = new Map(decisions.map((d) => [d.studentId, d.decision]));
  const excluded = new Set(exclusions.map((r) => r.studentId));
  const byName = new Map(classrooms.map((c) => [c.name, c.id]));
  const saved = new Map<string, typeof placements>();
  for (const placement of placements) {
    const rows = saved.get(placement.studentId) ?? [];
    rows.push(placement);
    saved.set(placement.studentId, rows);
  }
  return {
    classrooms,
    students: students.map((st) => {
      const existing = saved.get(st.id) ?? (excluded.has(st.id) ? [] : undefined);
      const proposed = st.classroom ? proposedClassName(st.classroom.name, st.classroom.level, decided.get(st.id)) : null;
      return {
        id: st.id, number: st.studentNo, name: `${st.firstName} ${st.lastName}`,
        current: st.classroom?.name ?? null,
        classroomId: (existing ? existing.find((p) => p.kind === "MAIN")?.classroomId : proposed && byName.get(proposed)) || null,
        groupIds: existing
          ? existing.filter((p) => p.kind === "EXTRA").map((p) => p.classroomId)
          : proposed === null && st.classroom ? [] : st.memberships.flatMap((m) => byName.get(m.classroom.name) ?? []),
      };
    }),
  };
}

const TransferInput = z.object({
  sourceId: field.id(),
  students: z.array(z.object({
    id: field.id(),
    classroomId: field.optId(),
    groupIds: z.array(field.id()).max(50).transform((ids) => [...new Set(ids)]),
  })).min(1).max(10_000),
});

export async function saveAcademicYearTransfer(ownerId: string, targetId: string, input: unknown) {
  const { sourceId, students } = parse(TransferInput, input);
  const studentIds = [...new Set(students.map((s) => s.id))];
  if (studentIds.length !== students.length) throw invalid("Her öğrenci bir kez aktarılabilir.");
  if (students.some((s) => s.classroomId && s.groupIds.includes(s.classroomId))) {
    throw invalid("Bir sınıf, aynı öğrenci için hem ana sınıf hem ek grup olamaz.");
  }
  const classroomIds = [...new Set(students.flatMap((s) => [...(s.classroomId ? [s.classroomId] : []), ...s.groupIds]))];
  return prisma.$transaction(async (tx) => {
    const { target } = await draftTarget(ownerId, sourceId, targetId, tx);
    const eligible = await tx.student.count({ where: {
      ownerId, id: { in: studentIds },
      OR: [{ classroom: { academicYearId: sourceId } }, { memberships: { some: { classroom: { academicYearId: sourceId } } } }],
    } });
    if (eligible !== studentIds.length) throw conflict("Aktif yılın öğrenci listesi değişti. Önizlemeyi yeniden açın.");
    const classes = await tx.classroom.count({ where: { id: { in: classroomIds }, ownerId, academicYearId: target.id, archivedAt: null } });
    if (classes !== classroomIds.length) throw invalid("Hedef sınıflardan biri bu eğitim yılında bulunamadı.");
    const writes = students.flatMap(({ id, classroomId, groupIds }) => [
      ...(classroomId ? [{ studentId: id, classroomId, kind: "MAIN", startsOn: target.startsOn }] : []),
      ...groupIds.map((groupId) => ({ studentId: id, classroomId: groupId, kind: "EXTRA", startsOn: target.startsOn })),
    ]);
    const exclusions = students.filter((s) => !s.classroomId && !s.groupIds.length).map((s) => ({ academicYearId: target.id, studentId: s.id }));
    await tx.academicYearExclusion.deleteMany({ where: { academicYearId: target.id, studentId: { in: studentIds } } });
    if (exclusions.length) await tx.academicYearExclusion.createMany({ data: exclusions });
    await tx.studentPlacement.deleteMany({ where: { studentId: { in: studentIds }, classroom: { ownerId, academicYearId: target.id } } });
    if (writes.length) await tx.studentPlacement.createMany({ data: writes });
    return { placed: students.filter((s) => s.classroomId || s.groupIds.length).length };
  }, { timeout: 25_000 });
}

/** Yıl seçimini ve mevcut ekranların kullandığı güncel sınıf alanlarını bir işlemde günceller. */
export async function activateAcademicYear(ownerId: string, id: string) {
  return prisma.$transaction(async (tx) => {
    const [target, source] = await Promise.all([ownedYear(ownerId, id, tx), activeAcademicYear(ownerId, tx)]);
    if (target.active) return target;
    if (source && target.startsOn <= source.endsOn) throw conflict("Yalnızca daha sonraki bir eğitim yılı etkinleştirilebilir.");

    if (source) {
      const pending = await tx.student.count({ where: {
        ownerId,
        OR: [{ classroom: { academicYearId: source.id } }, { memberships: { some: { classroom: { academicYearId: source.id } } } }],
        placements: { none: { classroom: { academicYearId: id, archivedAt: null }, endsOn: null } },
        yearExclusions: { none: { academicYearId: id } },
      } });
      if (pending) throw conflict(`${pending} öğrenci için aktarım kararı bekliyor. Önizlemeyi kaydedin.`);
    }

    if (!source) {
      const legacy = await tx.classroom.findMany({ where: { ownerId, academicYearId: null, archivedAt: null },
        include: { students: { select: { id: true } }, members: { select: { studentId: true } } } });
      const startsOn = ymd() > target.startsOn ? ymd() : target.startsOn;
      const names = new Set((await tx.classroom.findMany({ where: { ownerId, academicYearId: id }, select: { name: true } })).map((c) => c.name));
      const duplicate = legacy.find((c) => names.has(c.name));
      if (duplicate) throw conflict(`Yeni yılda “${duplicate.name}” zaten açılmış. Eski sınıfı ve geçmişini taşımak için taslak sınıfın adını değiştirin.`);
      for (const classroom of legacy) {
        await tx.classroom.update({ where: { id: classroom.id }, data: { academicYearId: id } });
        const members = [
          ...classroom.students.map((s) => ({ studentId: s.id, classroomId: classroom.id, kind: "MAIN", startsOn })),
          ...classroom.members.map((s) => ({ studentId: s.studentId, classroomId: classroom.id, kind: "EXTRA", startsOn })),
        ];
        if (members.length) await tx.studentPlacement.createMany({ data: members });
      }
    }

    const day = ymd() > target.startsOn ? ymd() : target.startsOn;
    const rows = await tx.studentPlacement.findMany({
      where: {
        classroom: { ownerId, academicYearId: id, archivedAt: null }, startsOn: { lte: day },
        OR: [{ endsOn: null }, { endsOn: { gt: day } }],
      },
      select: { studentId: true, classroomId: true, kind: true },
    });
    const groups = new Map<string, string[]>();
    for (const row of rows.filter((r) => r.kind === "MAIN")) {
      const ids = groups.get(row.classroomId) ?? [];
      ids.push(row.studentId);
      groups.set(row.classroomId, ids);
    }
    await tx.student.updateMany({ where: { ownerId, classroomId: { not: null } }, data: { classroomId: null } });
    for (const [classroomId, ids] of groups) {
      await tx.student.updateMany({ where: { ownerId, id: { in: ids } }, data: { classroomId } });
    }
    await tx.classMember.deleteMany({ where: { ownerId, classroom: { academicYearId: id } } });
    const extras = rows.filter((r) => r.kind === "EXTRA").map(({ studentId, classroomId }) => ({ ownerId, studentId, classroomId }));
    if (extras.length) await tx.classMember.createMany({ data: extras });
    await tx.academicYear.updateMany({ where: { ownerId, active: true }, data: { active: false } });
    return tx.academicYear.update({ where: { id }, data: { active: true } });
  }, { timeout: 25_000 });
}

export type AcademicYearTransfer = Awaited<ReturnType<typeof previewAcademicYearTransfer>>;
