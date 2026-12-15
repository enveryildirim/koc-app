import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { conflict, invalid, notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { addDays } from "@/shared/date";
import { getClassroom } from "@/modules/enrollment/server";
import { EVENT_KINDS, nationalHolidays } from "../calendar";

export type DateRange = { from: string; to: string };

/** Aralıkla kesişen etkinlikler. Sınıf(lar) verilirse kurum geneli + o sınıfların etkinlikleri. */
export async function listEvents(ownerId: string, range: DateRange, classroomId?: string | string[]) {
  const ids = classroomId === undefined ? undefined : ([] as string[]).concat(classroomId);
  return prisma.calendarEvent.findMany({
    where: {
      ownerId,
      startDate: { lte: range.to },
      endDate: { gte: range.from },
      ...(ids ? { OR: [{ classroomId: null }, { classroomId: { in: ids } }] } : {}),
    },
    include: { classroom: { select: { name: true } } },
    orderBy: [{ startDate: "asc" }, { title: "asc" }],
  });
}

/**
 * Bugün ya da sonra başlayan (sürüyorsa bugünü kapsayan) en yakın kurum geneli resmî sınav ve kalan gün (bugün = 0).
 * Sınıfa bağlı resmî sınav sayılmaz: kalan gün bütün birim için gösterilir.
 */
export async function nextOfficialExam(ownerId: string, today: string) {
  const event = await prisma.calendarEvent.findFirst({
    where: { ownerId, kind: "OFFICIAL_EXAM", classroomId: null, endDate: { gte: today } },
    orderBy: [{ startDate: "asc" }, { title: "asc" }],
    select: { id: true, title: true, startDate: true, endDate: true },
  });
  if (!event) return null;
  const days = Math.max(0, Math.round((Date.parse(event.startDate) - Date.parse(today)) / 86400000));
  return { ...event, days };
}

/**
 * Önümüzdeki `days` gün içinde başlayan (sürüyorsa bugünü kapsayan) okul yazılıları, kalan günle (bugün = 0): Özet'te
 * "yazılıya X gün". Sınıfa bağlı olanlar sınıf adıyla gelir.
 */
export async function upcomingSchoolExams(ownerId: string, today: string, days = 21) {
  const events = await prisma.calendarEvent.findMany({
    where: { ownerId, kind: "SCHOOL_EXAM", endDate: { gte: today }, startDate: { lte: addDays(today, days) } },
    orderBy: [{ startDate: "asc" }, { title: "asc" }],
    select: { id: true, title: true, startDate: true, endDate: true, classroom: { select: { name: true } } },
  });
  return events.map((e) => ({
    id: e.id, title: e.title, startDate: e.startDate, endDate: e.endDate, classroom: e.classroom?.name ?? null,
    days: Math.max(0, Math.round((Date.parse(e.startDate) - Date.parse(today)) / 86400000)),
  }));
}

/** Verilen günü kapsayan tatiller (kurum geneli ve sınıf bazlı). */
export async function holidaysOn(ownerId: string, date: string) {
  return prisma.calendarEvent.findMany({
    where: { ownerId, kind: "HOLIDAY", startDate: { lte: date }, endDate: { gte: date } },
    include: { classroom: { select: { name: true } } },
  });
}

/** [from, to] aralığıyla kesişen tatiller; `onDay` ile bir günü kapsayanlar seçilir (holidaysOn'un toplu hâli). */
export async function holidaysBetween(ownerId: string, from: string, to: string) {
  const list = await prisma.calendarEvent.findMany({
    where: { ownerId, kind: "HOLIDAY", startDate: { lte: to }, endDate: { gte: from } },
    include: { classroom: { select: { name: true } } },
  });
  return { list, onDay: (date: string) => list.filter((h) => h.startDate <= date && h.endDate >= date) };
}

const EventInput = z
  .object({
    title: field.text(200, "Başlık gerekli."),
    kind: z.string().refine((k) => !!EVENT_KINDS[k], "Geçersiz etkinlik türü.").default("EVENT"),
    startDate: field.ymd(),
    endDate: z.union([field.ymd(), z.literal("")]).nullish(),
    classroomId: field.optId(),
    note: field.optText(1000),
    parentVisible: z.boolean().optional(),
  })
  .transform((e) => ({ ...e, endDate: e.endDate || e.startDate, parentVisible: e.parentVisible ?? EVENT_KINDS[e.kind].parentDefault }))
  .refine((e) => e.endDate >= e.startDate, "Bitiş tarihi başlangıçtan önce olamaz.");

async function parseEvent(ownerId: string, input: unknown) {
  const e = parse(EventInput, input);
  if (e.classroomId) {
    try {
      await getClassroom(ownerId, e.classroomId);
    } catch {
      throw invalid("Sınıf bulunamadı.");
    }
  }
  return e;
}

async function ownedEvent(ownerId: string, id: string) {
  const e = await prisma.calendarEvent.findFirst({ where: { id, ownerId } });
  if (!e) throw notFound("Etkinlik bulunamadı.");
  return e;
}

export async function createEvent(ownerId: string, input: unknown) {
  return prisma.calendarEvent.create({ data: { ownerId, ...(await parseEvent(ownerId, input)) } });
}

export async function updateEvent(ownerId: string, id: string, input: unknown) {
  const e = await ownedEvent(ownerId, id);
  await prisma.calendarEvent.update({ where: { id: e.id }, data: await parseEvent(ownerId, input) });
}

export async function deleteEvent(ownerId: string, id: string) {
  const e = await ownedEvent(ownerId, id);
  await prisma.calendarEvent.delete({ where: { id: e.id } });
}

/** Eğitim yılının sabit tarihli resmî tatillerini ekler; aynı gün aynı adla zaten varsa atlar. */
export async function addNationalHolidays(ownerId: string, year: number) {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw invalid("Geçersiz eğitim yılı.");
  const list = nationalHolidays(year);
  const existing = await prisma.calendarEvent.findMany({
    where: { ownerId, kind: "HOLIDAY", classroomId: null, startDate: { in: list.map((h) => h.date) } },
    select: { startDate: true, title: true },
  });
  const has = new Set(existing.map((e) => `${e.startDate}|${e.title}`));
  const todo = list.filter((h) => !has.has(`${h.date}|${h.title}`));
  if (!todo.length) throw conflict("Bu eğitim yılının resmî tatilleri zaten ekli.");
  await prisma.calendarEvent.createMany({
    data: todo.map((h) => ({ ownerId, kind: "HOLIDAY", title: h.title, startDate: h.date, endDate: h.date, parentVisible: true })),
  });
  return { added: todo.length };
}

/** Sınıf kapatılırken ona ait takvim kayıtlarını koruma kararında kullanılır. */
export function calendarCountForClassroom(ownerId: string, classroomId: string, db: Prisma.TransactionClient = prisma) {
  return db.calendarEvent.count({ where: { ownerId, classroomId } });
}
