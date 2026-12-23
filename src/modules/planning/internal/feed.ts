import { addDays, ymd } from "@/shared/date";
import { examsBetween } from "@/modules/exams/server";
import { homeworkDueBetween } from "@/modules/homework/server";
import type { CalendarItem } from "../calendar";
import { listEvents, type DateRange } from "./events";

/**
 * Takvimin tek kaynağı: elle girilen etkinlikler + denemeler + ödev teslimleri, tarihe göre sıralı.
 * Sınıf(lar) verilirse kurum geneli kayıtlar ve o sınıflara ait olanlar döner.
 */
export async function calendarFeed(ownerId: string, range: DateRange, classroomId?: string | string[]): Promise<CalendarItem[]> {
  const [events, exams, homework] = await Promise.all([
    listEvents(ownerId, range, classroomId),
    examsBetween(ownerId, range.from, range.to),
    homeworkDueBetween(ownerId, range.from, range.to, classroomId),
  ]);
  const items: CalendarItem[] = [
    ...events.map((e) => ({
      key: `e:${e.id}`,
      kind: e.kind,
      title: e.title,
      start: e.startDate,
      end: e.endDate,
      classroomId: e.classroomId,
      classroom: e.classroom?.name ?? null,
      note: e.note,
      href: null,
      eventId: e.id,
      parentVisible: e.parentVisible,
      subject: null,
    })),
    ...exams.map((x) => ({
      key: `x:${x.id}`,
      kind: "DENEME",
      title: x.name,
      start: ymd(x.date),
      end: ymd(x.date),
      classroomId: null,
      classroom: null,
      note: x.targetStudentId ? "Özel deneme" : x.type,
      href: `/kurum/denemeler/${x.id}`,
      eventId: null,
      parentVisible: !x.targetStudentId,
      subject: null,
    })),
    ...homework.map((h) => ({
      key: `h:${h.id}`,
      kind: h.kind === "MEMORIZATION" ? "EZBER" : h.kind === "PERFORMANCE_TASK" ? "PERFORMANS" : "ODEV",
      title: h.subject ? `${h.subject}: ${h.title}` : h.title,
      start: ymd(h.dueDate),
      end: ymd(h.dueDate),
      classroomId: h.classroomId,
      classroom: h.assignee,
      note: "",
      href: `/kurum/odevler/${h.id}`,
      eventId: null,
      parentVisible: true,
      subject: h.subject || null,
      ...(h.studentIds ? { studentIds: h.studentIds } : {}),
    })),
  ];
  return items.sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title, "tr"));
}

/**
 * Veli karnesi için yaklaşanlar (bugünden itibaren `days` gün): velilere açık etkinlikler, sınıfın
 * ödev teslimleri ve öğrencinin daha önce girdiği türdeki denemeler. Kurum içi bağlantılar çıkarılır.
 * Sonuç sınıf başına bir kez okunabilsin diye öğrenciye özel ödevler `studentIds` ile döner; karneye `upcomingOf` ile alınır.
 */
export async function upcomingForClass(ownerId: string, classroomId: string | null, examTypes: string[], today: string, days = 30) {
  const range = { from: today, to: addDays(today, days) };
  const items = await calendarFeed(ownerId, range, classroomId ?? []);
  return items
    .filter((i) => i.parentVisible && (i.kind !== "DENEME" || examTypes.includes(i.note)))
    .map((i) => ({ key: i.key, kind: i.kind, title: i.title, start: i.start, end: i.end, note: i.kind === "DENEME" ? "" : i.note, studentIds: i.studentIds }));
}

/** Sınıfın yaklaşanlarından öğrencinin görebilecekleri: başka öğrenciye özel ödev çıkarılır, öğrenci listesi veliye gitmez. */
export const upcomingOf = (items: Awaited<ReturnType<typeof upcomingForClass>>, studentId: string) =>
  items
    .filter((i) => !i.studentIds || i.studentIds.includes(studentId))
    .map(({ key, kind, title, start, end, note }) => ({ key, kind, title, start, end, note }));
