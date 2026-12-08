import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { AppError } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { catalogResolver } from "@/modules/catalog/server";
import { curriculumForClass } from "@/modules/curriculum/server";
import { activeAcademicYear } from "@/modules/enrollment/server";
import { buildSlots, newRows, planningYearRange } from "./lessonPlans";

/**
 * Kurum taşıma (transfer modülü) için yıllık planlar ve tatiller. Planlar: taşınan sınıfların planları, konu listesi (metin) ve başlangıcıyla.
 * İçe aktarmada konular hedef yılın takvimine (tatiller dahil) yeniden dağıtılır; "işlendi" işaretleri ve yoklama bağı taşınmaz.
 */

/** classroomIds: pakete giren sınıflar; year: o sınıfların eğitim yılı (null: yılsız sınıflar, bütün planları). */
export async function exportPlansPackage(ownerId: string, classroomIds: string[], year: number | null) {
  const plans = await prisma.lessonPlan.findMany({
    where: { ownerId, classroomId: { in: classroomIds }, ...(year ? { year } : {}) },
    orderBy: [{ classroomId: "asc" }, { subject: "asc" }],
    select: {
      classroomId: true, subject: true, year: true, startDate: true, source: true,
      curriculumLevel: { select: { name: true } },
      items: { orderBy: { order: "asc" }, select: { topic: true, unit: true, curriculumTopicId: true } },
    },
  });
  return { plans: plans.map(({ curriculumLevel, ...p }) => ({ ...p, curriculumLevel: curriculumLevel?.name ?? "" })) };
}

const PlansPackage = z.object({
  plans: z.array(z.object({
    classroomId: z.string().min(1).max(64),
    subject: z.string().trim().min(1).max(200),
    year: z.number().int().min(2000).max(2100),
    startDate: z.string().max(10),
    source: z.string().max(200_000),
    curriculumLevel: z.string().max(60).default(""),
    items: z.array(z.object({
      topic: z.string().max(1_000),
      unit: z.string().max(300).default(""),
      curriculumTopicId: z.string().max(64).nullable().default(null),
    })).max(1_000),
  })).max(20_000),
}, "Paketteki yıllık planlar bozuk.");

/**
 * Planları hedef sınıflara ekler. Sınıfın aynı yıl ve dersteki planı varsa atlanır. Yıl sınıfın eğitim yılıdır; başlangıç aynı yılda
 * ve yılın içindeyse korunur, değilse yılın ilk günü olur. Metni okunamayan plan eklenmez (`failed`).
 * classroomIds: paketteki → hedefteki sınıf; topicIds: paketteki → hedefteki müfredat konusu (yoksa konular adla bağlanır).
 */
export async function importPlansPackage(
  ownerId: string,
  input: unknown,
  ctx: { classroomIds: Map<string, string>; topicIds: Map<string, string> },
  tx: Prisma.TransactionClient,
) {
  const pkg = parse(PlansPackage, input);
  const catalog = await catalogResolver(ownerId, tx);
  let created = 0;
  let skipped = 0;
  let failed = 0;
  for (const p of pkg.plans) {
    const classroomId = ctx.classroomIds.get(p.classroomId);
    const subject = catalog.subject(p.subject);
    if (!classroomId || !subject) {
      skipped++;
      continue;
    }
    const classroom = await tx.classroom.findFirst({ where: { id: classroomId, ownerId }, select: { academicYear: { select: { year: true } } } });
    const year = classroom?.academicYear?.year ?? p.year;
    if (await tx.lessonPlan.findFirst({ where: { ownerId, classroomId, year, OR: [{ subject: subject.name }, { subjectId: subject.id }] }, select: { id: true } })) {
      skipped++;
      continue;
    }
    // Müfredat seti hedefte yoksa seçim boş kalır (konular sınıfın düzeyinden bulunur)
    let levelId = p.curriculumLevel ? (catalog.level(p.curriculumLevel)?.id ?? null) : null;
    await catalog.flush();
    if (levelId && !(await curriculumForClass(ownerId, subject.name, "", levelId, tx)).length) levelId = null;
    const range = await planningYearRange(ownerId, year, tx);
    const startDate = year === p.year && p.startDate >= range.from && p.startDate <= range.to ? p.startDate : range.from;
    const previous = p.items.map((i) => ({ topic: i.topic, unit: i.unit, curriculumTopicId: i.curriculumTopicId ? (ctx.topicIds.get(i.curriculumTopicId) ?? null) : null }));
    let slots;
    try {
      slots = await buildSlots(ownerId, classroomId, subject.name, year, p.source, startDate, levelId, previous, tx);
    } catch (e) {
      if (e instanceof AppError && e.kind === "invalid") {
        failed++;
        continue;
      }
      throw e;
    }
    const plan = await tx.lessonPlan.create({
      data: { ownerId, classroomId, subject: subject.name, subjectId: subject.id, year, startDate, source: p.source, curriculumLevelId: levelId },
    });
    await tx.planItem.createMany({ data: newRows(plan.id, slots) });
    created++;
  }
  await catalog.flush();
  return { created, skipped, failed };
}

/* ------------------------------ Tatiller ------------------------------ */

/**
 * Kurum geneli tatiller (sınıfa özel olanlar hariç): etkin eğitim yılının başından itibaren; etkin yıl yoksa hepsi.
 * Yıllık planların haftaları tatillere göre dağıtıldığı için planlardan önce içe aktarılır.
 */
export async function exportHolidaysPackage(ownerId: string) {
  const active = await activeAcademicYear(ownerId);
  const holidays = await prisma.calendarEvent.findMany({
    where: { ownerId, kind: "HOLIDAY", classroomId: null, ...(active ? { endDate: { gte: active.startsOn } } : {}) },
    orderBy: [{ startDate: "asc" }, { title: "asc" }],
    select: { title: true, startDate: true, endDate: true, note: true, parentVisible: true },
  });
  return { holidays };
}

const HolidaysPackage = z.object({
  holidays: z.array(z.object({
    title: z.string().trim().min(1).max(200),
    startDate: field.ymd(),
    endDate: field.ymd(),
    note: z.string().max(2_000).default(""),
    parentVisible: z.boolean().default(true),
  }).refine((h) => h.startDate <= h.endDate)).max(5_000),
}, "Paketteki tatiller bozuk.");

/** Tatilleri tarihleriyle olduğu gibi ekler (yıla kaydırılmaz: dini bayramlar her yıl başka güne düşer). Aynı ad ve tarihler varsa atlanır. */
export async function importHolidaysPackage(ownerId: string, input: unknown, tx: Prisma.TransactionClient) {
  const pkg = parse(HolidaysPackage, input);
  const key = (h: { title: string; startDate: string; endDate: string }) => `${h.startDate}\u0000${h.endDate}\u0000${h.title.trim().toLocaleLowerCase("tr-TR")}`;
  const taken = new Set((await tx.calendarEvent.findMany({
    where: { ownerId, kind: "HOLIDAY", classroomId: null },
    select: { title: true, startDate: true, endDate: true },
  })).map(key));
  const data = pkg.holidays.filter((h) => !taken.has(key(h))).map((h) => ({ ...h, ownerId, kind: "HOLIDAY", classroomId: null }));
  if (data.length) await tx.calendarEvent.createMany({ data });
  return { created: data.length, skipped: pkg.holidays.length - data.length };
}
