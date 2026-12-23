import { prisma } from "@/shared/db";
import { invalid, notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { Prisma } from "@prisma/client";
import { addDays, dayOfWeek } from "@/shared/date";
import { academicYearForDate, classRosterOn, listAcademicYears, listStudents } from "@/modules/enrollment/server";
import { parseSlot } from "./validate";
import { teachesSubject } from "./teachers";

const STATUSES = ["PRESENT", "ABSENT", "LATE", "EXCUSED"];
const isStatus = (v: unknown): v is string => typeof v === "string" && STATUSES.includes(v);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Yoklamanın hangi derse alındığı: var olan oturum, programdaki dersin o günkü oturumu ya da ek ders. */
export type AttendanceTarget = { sessionId: string } | { slotId: string; date: string };

const TakeAttendanceInput = z.object({
  date: field.ymd("Geçersiz tarih."),
  sessionId: field.optId(),
  slotId: field.optId(),
  /** Programda olmayan ek ders: { classroomId, teacherId, courseId, lessonType, startTime, endTime } (`parseSlot` doğrular) */
  extra: z.record(z.string(), z.unknown()).nullish(),
  /** { [studentId]: PRESENT | ABSENT | LATE | EXCUSED }; geçersiz durumlar sessizce atlanır */
  lateMinutes: z.record(z.string(), z.number().int().positive().max(2147483647).nullable()).optional(),
  statuses: z
    .record(z.string(), z.unknown())
    .nullish()
    .transform((v) => v ?? {}),
});

/**
 * Yoklama kaydeder ve oturum kimliğini döndürür.
 * Ders şunlardan biriyle seçilir: `sessionId` (var olan oturum), `slotId` (slotId+date oturumu yoksa oluşturulur)
 * ya da `extra` (programda olmayan ek ders → yeni oturum). Yalnızca oturumun sınıfındaki öğrenciler ve geçerli
 * durumlar kaydedilir (ek üyeler dahil); diğerleri sessizce yok sayılır.
 */
/** Öğretmen yalnızca kendi dersine (programdaki öğretmeni ya da dersin sorumlusu) yazabilir. */
async function assertTeaches(ownerId: string, teacherId: string | undefined, l: { teacherId: string; classroomId: string; subject: string }) {
  if (!teacherId || l.teacherId === teacherId) return;
  if (await teachesSubject(ownerId, teacherId, l.classroomId, l.subject)) return;
  throw notFound("Ders bulunamadı.");
}

/** `opts.teacherId`: öğretmen oturumu; yalnızca kendi derslerine yazabilir. */
export async function takeAttendance(ownerId: string, input: unknown, opts: { teacherId?: string } = {}) {
  const b = parse(TakeAttendanceInput, input);
  const { date } = b;

  let session;
  if (b.sessionId) {
    session = await prisma.lessonSession.findFirst({ where: { id: b.sessionId, ownerId } });
    if (!session) throw notFound("Ders bulunamadı.");
    await assertTeaches(ownerId, opts.teacherId, session);
  } else if (b.slotId) {
    const slot = await prisma.scheduleSlot.findFirst({ where: { id: b.slotId, ownerId } });
    if (!slot) throw notFound("Ders bulunamadı.");
    await assertTeaches(ownerId, opts.teacherId, slot);
    session = await prisma.lessonSession.upsert({
      where: { slotId_date: { slotId: slot.id, date } },
      update: {},
      create: {
        ownerId,
        slotId: slot.id,
        classroomId: slot.classroomId,
        teacherId: slot.teacherId,
        subject: slot.subject,
        lessonType: slot.lessonType,
        date,
        startTime: slot.startTime,
        endTime: slot.endTime,
      },
    });
  } else if (b.extra) {
    // Ek ders de sınıfın var olan bir dersine bağlanır; oturum ders adını taşır (LessonSession'da ders kimliği yok)
    const { dayOfWeek: _d, courseId: _c, ...d } = await parseSlot(ownerId, { ...b.extra, dayOfWeek: 1 });
    void _d;
    void _c;
    if (opts.teacherId) {
      if (d.teacherId !== opts.teacherId) throw invalid("Ek dersi yalnızca kendi adınıza girebilirsiniz.");
      // Kendi adına girmek yetmez: sınıfın bu dersini okutuyor olmalı (programda ya da dersin sorumlusu)
      if (!(await teachesSubject(ownerId, opts.teacherId, d.classroomId, d.subject))) throw notFound("Ders bulunamadı.");
    }
    session = await prisma.lessonSession.create({ data: { ownerId, slotId: null, date, ...d } });
  } else {
    throw invalid("Ders seçilmedi.");
  }

  const { statuses } = b;
  const ids = Object.keys(statuses);
  if (ids.length) {
    const [roster, saved] = await Promise.all([
      classRosterOn(ownerId, [session.classroomId], session.date),
      prisma.attendance.findMany({ where: { sessionId: session.id, studentId: { in: ids } }, select: { studentId: true } }),
    ]);
    const valid = [...roster, ...saved.map((s) => ({ id: s.studentId }))];
    const ok = new Set(valid.map((s) => s.id));
    const sessionId = session.id;
    await prisma.$transaction(
      Object.entries(statuses)
        .filter((e): e is [string, string] => ok.has(e[0]) && isStatus(e[1]))
        .map(([studentId, status]) => {
          const lateMinutes = status === "LATE" ? b.lateMinutes?.[studentId] : null;
          return prisma.attendance.upsert({
            where: { sessionId_studentId: { sessionId, studentId } },
            update: { status, ...(lateMinutes === undefined ? {} : { lateMinutes }) },
            create: { sessionId, studentId, status, lateMinutes },
          });
        }),
    );
  }
  return { sessionId: session.id };
}

/** Ders oturumunu ve yoklamasını siler. */
export async function deleteSession(ownerId: string, id: string, opts: { teacherId?: string } = {}) {
  const s = await prisma.lessonSession.findFirst({ where: { id, ownerId } });
  if (!s || (opts.teacherId && s.teacherId !== opts.teacherId)) throw notFound();
  await prisma.lessonSession.delete({ where: { id } });
}

const withCount = { include: { _count: { select: { students: true, members: true } } } } as const;
const findSlots = (where: Prisma.ScheduleSlotWhereInput) =>
  prisma.scheduleSlot.findMany({ where, include: { classroom: withCount, teacher: true } });
const findSessions = (where: Prisma.LessonSessionWhereInput) =>
  prisma.lessonSession.findMany({ where, include: { classroom: withCount, teacher: true, attendances: { select: { studentId: true, status: true } } } });
type SlotRow = Awaited<ReturnType<typeof findSlots>>[number];
type SessionRow = Awaited<ReturnType<typeof findSessions>>[number];

/**
 * Bir günün dersleri: o günün programındaki dersler (varsa o günkü oturumlarıyla) + programda olmayan
 * (ek ya da programdan silinmiş) oturumlar. Başlangıç saati ve sınıfa göre sıralı.
 * `taken`: en az bir öğrencinin yoklaması girilmiş; `total`: sınıfın öğrenci sayısı (ek üyeler dahil).
 * `absentIds`: gelmeyen öğrenciler; günün toplamında aynı öğrenci bir kez sayılsın diye.
 * `key`: dersin günlük listedeki kimliği; programdaki derste slot, ek derste oturum kimliği.
 */
function buildLessons(slots: SlotRow[], sessions: SessionRow[]) {
  const bySlot = new Map<string, SessionRow>();
  for (const s of sessions) if (s.slotId) bySlot.set(s.slotId, s);
  const slotIds = new Set(slots.map((sl) => sl.id));
  const summary = (s?: (typeof sessions)[number]) => ({
    taken: !!s && s.attendances.length > 0,
    absent: s?.attendances.filter((a) => a.status === "ABSENT").length ?? 0,
    absentIds: s?.attendances.filter((a) => a.status === "ABSENT").map((a) => a.studentId) ?? [],
    late: s?.attendances.filter((a) => a.status === "LATE").length ?? 0,
    excused: s?.attendances.filter((a) => a.status === "EXCUSED").length ?? 0,
  });

  return [
    ...slots.map((sl) => {
      const s = bySlot.get(sl.id);
      return {
        key: sl.id,
        slotId: sl.id as string | null,
        sessionId: s?.id ?? null,
        classroomId: sl.classroomId,
        classroom: sl.classroom.name,
        subject: sl.subject,
        teacher: sl.teacher.name,
        teacherId: sl.teacherId,
        lessonType: sl.lessonType,
        startTime: sl.startTime,
        endTime: sl.endTime,
        ...summary(s),
        total: sl.classroom._count.students + sl.classroom._count.members,
        extra: false,
      };
    }),
    ...sessions
      .filter((s) => !s.slotId || !slotIds.has(s.slotId))
      .map((s) => ({
        key: s.id,
        slotId: s.slotId,
        sessionId: s.id as string | null,
        classroomId: s.classroomId,
        classroom: s.classroom.name,
        subject: s.subject,
        teacher: s.teacher.name,
        teacherId: s.teacherId,
        lessonType: s.lessonType,
        startTime: s.startTime,
        endTime: s.endTime,
        ...summary(s),
        total: s.classroom._count.students + s.classroom._count.members,
        extra: true,
      })),
  ].sort((a, b) => a.startTime.localeCompare(b.startTime) || a.classroom.localeCompare(b.classroom, "tr"));
}

export type DayLesson = ReturnType<typeof buildLessons>[number];

/** Verilen günün dersleri: programdaki dersler (oturumu varsa yoklama özetiyle) ve programda olmayan ek dersler. */
export async function lessonsOn(ownerId: string, date: string) {
  const year = await academicYearForDate(ownerId, date);
  const [slots, sessions] = await Promise.all([
    findSlots({ ownerId, dayOfWeek: dayOfWeek(date), classroom: { academicYearId: year?.id ?? null, archivedAt: null } }),
    findSessions({ ownerId, date }),
  ]);
  return buildLessons(slots, sessions);
}

/** [from, to] aralığındaki her gün için `lessonsOn` ile aynı liste (gün → dersler); gün gün sorgu atmamak için. */
export async function lessonsBetween(ownerId: string, from: string, to: string) {
  const years = (await listAcademicYears(ownerId)).filter((y) => y.startsOn <= to && y.endsOn >= from);
  const [slots, sessions] = await Promise.all([
    findSlots({ ownerId, classroom: { archivedAt: null, OR: [{ academicYearId: null }, { academicYearId: { in: years.map((y) => y.id) } }] } }),
    findSessions({ ownerId, date: { gte: from, lte: to } }),
  ]);
  const out = new Map<string, DayLesson[]>();
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const dow = dayOfWeek(d);
    const yearId = years.find((y) => y.startsOn <= d && d <= y.endsOn)?.id ?? null;
    out.set(d, buildLessons(slots.filter((s) => s.dayOfWeek === dow && s.classroom.academicYearId === yearId), sessions.filter((s) => s.date === d)));
  }
  return out;
}

/**
 * Yoklama listesi: dersin bilgisi, sınıfın öğrencileri (ek üyeler dahil, ada göre) ve varsa daha önce girilmiş durumlar.
 * Ders bulunamazsa / başka kurumunsa null. `extra`: programa bağlı olmayan oturum.
 */
export async function attendanceSheet(ownerId: string, target: AttendanceTarget) {
  let lesson;
  let sessionId: string | null = null;
  let extra = false;

  if ("sessionId" in target) {
    const s = await prisma.lessonSession.findFirst({ where: { id: target.sessionId, ownerId }, include: { classroom: true, teacher: true } });
    if (!s) return null;
    lesson = { ...s, classroom: s.classroom.name, teacher: s.teacher.name };
    sessionId = s.id;
    extra = !s.slotId;
  } else {
    if (!DATE.test(target.date)) return null;
    const sl = await prisma.scheduleSlot.findFirst({ where: { id: target.slotId, ownerId }, include: { classroom: true, teacher: true } });
    if (!sl) return null;
    lesson = { ...sl, classroom: sl.classroom.name, teacher: sl.teacher.name, date: target.date };
    const s = await prisma.lessonSession.findUnique({ where: { slotId_date: { slotId: sl.id, date: target.date } } });
    sessionId = s?.id ?? null;
  }

  const [roster, existing] = await Promise.all([
    classRosterOn(ownerId, [lesson.classroomId], lesson.date),
    sessionId ? prisma.attendance.findMany({ where: { sessionId } }) : Promise.resolve([]),
  ]);
  const inClass = new Set(roster.map((s) => s.id));
  const former = existing.map((a) => a.studentId).filter((id) => !inClass.has(id));
  const students = former.length ? [...roster, ...await listStudents(ownerId, { ids: former }, "name")] : roster;
  return {
    lesson: {
      classroomId: lesson.classroomId,
      classroom: lesson.classroom,
      subject: lesson.subject,
      teacher: lesson.teacher,
      teacherId: lesson.teacherId,
      lessonType: lesson.lessonType,
      startTime: lesson.startTime,
      endTime: lesson.endTime,
      date: lesson.date,
    },
    sessionId,
    extra,
    students,
    lateMinutes: Object.fromEntries(existing.map((a) => [a.studentId, a.lateMinutes])) as Record<string, number | null>,
    marks: Object.fromEntries(existing.map((a) => [a.studentId, a.status])) as Record<string, string>,
  };
}

/** Bir öğrencinin yoklama kayıtları (oturum + öğretmeniyle); isteğe bağlı tarih aralığı (YYYY-MM-DD, dahil). */
export async function studentAttendance(ownerId: string, studentId: string, range: { from?: string; to?: string } = {}) {
  return prisma.attendance.findMany({
    where: {
      studentId,
      session: { ownerId, ...(range.from || range.to ? { date: { gte: range.from, lte: range.to } } : {}) },
    },
    include: { session: { include: { teacher: true } } },
  });
}

/** Sınıfın geçmiş ders oturumu sayısı (arşivleme kararı için: oturumu olan sınıf silinmez). */
export async function sessionCountForClassroom(ownerId: string, classroomId: string, db: Prisma.TransactionClient = prisma) {
  return db.lessonSession.count({ where: { ownerId, classroomId } });
}
