/**
 * Veliye aynı gün devamsızlık bildirimi — veri katmanı (sunucu). O gün yoklamada "gelmedi" işaretlenen öğrenciler ve
 * gelmedikleri dersler yoklamadan okunur; AbsenceNotice tablosu velinin bildirildiği kaydı tutar. Mesaj tarayıcıda
 * `absenceNoticeMessage` ile hazırlanır, gönderim (WhatsApp, kopyalama) kullanıcı tarafından yapılır.
 */
import { prisma } from "@/shared/db";
import { notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";

/** Tarihte en az bir derse gelmeyen öğrenciler (ada göre), gelmedikleri dersler ve bildirim kaydı. */
export async function absenceNotices(ownerId: string, date: string) {
  const rows = await prisma.attendance.findMany({
    where: { status: "ABSENT", session: { ownerId, date } },
    select: {
      studentId: true,
      session: { select: { startTime: true, subject: true, classroom: { select: { name: true } } } },
      student: { select: { firstName: true, lastName: true, parentName: true, parentPhone: true } },
    },
  });
  const ids = [...new Set(rows.map((r) => r.studentId))];
  const notices = ids.length ? await prisma.absenceNotice.findMany({ where: { ownerId, date, studentId: { in: ids } } }) : [];
  const noticeOf = new Map(notices.map((n) => [n.studentId, n]));
  const byStudent = new Map<string, { id: string; name: string; className: string; parentName: string; parentPhone: string; lessons: { startTime: string; subject: string }[] }>();
  for (const r of rows) {
    const entry = byStudent.get(r.studentId) ?? {
      id: r.studentId,
      name: `${r.student.firstName} ${r.student.lastName}`,
      className: r.session.classroom.name,
      parentName: r.student.parentName,
      parentPhone: r.student.parentPhone,
      lessons: [],
    };
    entry.lessons.push({ startTime: r.session.startTime, subject: r.session.subject });
    byStudent.set(r.studentId, entry);
  }
  return [...byStudent.values()]
    .map((s) => {
      const n = noticeOf.get(s.id);
      return {
        ...s,
        lessons: s.lessons.sort((a, b) => a.startTime.localeCompare(b.startTime)),
        notice: n ? { channel: n.channel, sentAt: n.sentAt.toISOString() } : null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

export type AbsenceNoticeRow = Awaited<ReturnType<typeof absenceNotices>>[number];

const NOTICE_CHANNELS = ["WHATSAPP", "COPY", "MANUAL"] as const;

const NoticeInput = z.discriminatedUnion(
  "action",
  [
    z.object({
      action: z.literal("sent"),
      date: field.ymd(),
      channel: z.enum(NOTICE_CHANNELS, "Geçersiz kanal."),
      studentId: field.id("Öğrenci bulunamadı."),
      message: z.string().max(5000).default(""),
    }),
    z.object({ action: z.literal("unsent"), date: field.ymd(), studentId: field.id("Öğrenci bulunamadı.") }),
  ],
  "Geçersiz işlem.",
);

/**
 * Bildirim kaydı:
 *  - sent:   { date, channel, studentId, message }   veliye bildirildi olarak işaretle
 *  - unsent: { date, studentId }                     işareti kaldır
 * Başka kurumun öğrencisi "bulunamadı" hatası verir.
 */
export async function updateAbsenceNotice(ownerId: string, input: unknown) {
  const body = parse(NoticeInput, input);
  const student = await prisma.student.findFirst({ where: { id: body.studentId, ownerId }, select: { id: true } });
  if (!student) throw notFound("Öğrenci bulunamadı.");
  const key = { studentId_date: { studentId: student.id, date: body.date } };
  if (body.action === "unsent") {
    await prisma.absenceNotice.deleteMany({ where: { ownerId, studentId: student.id, date: body.date } });
    return { notice: null };
  }
  const data = { channel: body.channel, message: body.message, sentAt: new Date() };
  const n = await prisma.absenceNotice.upsert({ where: key, create: { ownerId, studentId: student.id, date: body.date, ...data }, update: data });
  return { notice: { channel: n.channel, sentAt: n.sentAt.toISOString() } };
}
