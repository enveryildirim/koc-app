import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { conflict, invalid, notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { addDays } from "@/shared/date";
import { academicYearByNumber, academicYearForDate, activeAcademicYear, classroomsOf, getClassroom } from "@/modules/enrollment/server";
import { listCourses, listSlots, prepareClassProgramme, teachesSubject, writeClassProgramme } from "@/modules/schedule/server";
import { topicKey } from "@/modules/curriculum";
import { curriculumForClass } from "@/modules/curriculum/server";
import { resolveSubject } from "@/modules/catalog/server";
import { sameSubject } from "@/modules/catalog";
import { schoolYearOf, schoolYearRange } from "../calendar";
import { extraTopicsBetween } from "./extraTopics";
import { byWeek, itemState, layoutPlan, mondayOf, parsePlan, planProgress, type PlanSlot, type Range } from "../plan";

/** Planın dağıtımında atlanacak tatiller: kurum geneli + o sınıfa ait tatil etkinlikleri. */
export async function planningYearRange(ownerId: string, year: number, db: Prisma.TransactionClient = prisma) {
  const configured = await academicYearByNumber(ownerId, year, db);
  return configured ? { from: configured.startsOn, to: configured.endsOn } : schoolYearRange(year);
}

export async function holidayRanges(ownerId: string, classroomId: string, year: number, db: Prisma.TransactionClient = prisma): Promise<Range[]> {
  const { from, to } = await planningYearRange(ownerId, year, db);
  const list = await db.calendarEvent.findMany({
    where: { ownerId, kind: "HOLIDAY", startDate: { lte: to }, endDate: { gte: from }, OR: [{ classroomId: null }, { classroomId }] },
    select: { startDate: true, endDate: true },
  });
  return list.map((h) => ({ start: h.startDate, end: h.endDate }));
}

function parseSource(source: string) {
  const { lines, errors } = parsePlan(source);
  if (errors.length) throw invalid(errors[0]);
  if (!lines.length) throw invalid("En az bir konu girin.");
  if (lines.length > 300) throw invalid("Bir plan en fazla 300 konu içerebilir.");
  return lines;
}

const START_MSG = "Başlangıç tarihi seçilen eğitim yılı içinde olmalı.";
const startDateField = field.ymd(START_MSG);

/** Başlangıç tarihi (`YYYY-MM-DD`) o eğitim yılının içinde mi? */
async function startInYear(ownerId: string, startDate: string, year: number, db: Prisma.TransactionClient) {
  const { from, to } = await planningYearRange(ownerId, year, db);
  return startDate >= from && startDate <= to;
}

/** Plan metni: 300 satırlık plan bunun çok altında kalır. */
const planSource = z.string().max(100_000, "Plan metni çok uzun.");

const PlanCreateInput = z
  .object({
    subject: field.text(200, "Ders adı gerekli."),
    year: field.int(2000, 2100, "Geçersiz eğitim yılı."),
    classroomId: field.id("Sınıf bulunamadı."),
    curriculumLevelId: field.optId(),
    startDate: startDateField,
    source: planSource.default(""),
  });

/** Düzenleme: gönderilmeyen alan planın kayıtlı değerinde kalır. */
const PlanUpdateInput = z.object({
  curriculumLevelId: field.optId().optional(),
  startDate: startDateField.nullish(),
  source: planSource.nullish(),
});

const PlanCopyInput = z.object({ classroomIds: field.ids("En az bir sınıf seçin.") });

const TopicDoneInput = z
  .object({
    done: z.boolean().default(false),
    date: z.string().default(""),
    sessionId: field.optId(),
  })
  .superRefine((t, ctx) => {
    if (t.done && !field.ymd().safeParse(t.date).success) ctx.addIssue({ code: "custom", message: "Geçerli bir tarih girin." });
  });

type Slot = PlanSlot & { curriculumTopicId: string | null };

/**
 * Plan satırlarını sınıfın müfredat setine bağlar: önce aynı ünite + konu adı, sonra yalnızca konu adı
 * (büyük-küçük harf / şapka farkı gözetilmez). Müfredattaki her konu en fazla bir satıra bağlanır.
 */
async function linkSlots(
  ownerId: string, classroomId: string, subject: string,
  slots: (PlanSlot & { curriculumTopicId?: string | null })[],
  curriculumLevelId: string | null, db: Prisma.TransactionClient = prisma,
): Promise<Slot[]> {
  const level = (await db.classroom.findFirst({ where: { id: classroomId, ownerId }, select: { level: true } }))?.level ?? "";
  const topics = await curriculumForClass(ownerId, subject, level, curriculumLevelId, db);
  const available = new Set(topics.map((t) => t.id));
  const existing = slots.map((slot) => slot.curriculumTopicId && available.delete(slot.curriculumTopicId) ? slot.curriculumTopicId : null);
  const pick = (test: (t: (typeof topics)[number]) => boolean) => {
    const match = topics.filter(test);
    if (match.length !== 1) return null;
    return available.delete(match[0].id) ? match[0].id : null;
  };
  const exact = slots.map((slot, index) => {
    const name = topicKey(slot.topic);
    const unit = topicKey(slot.unit);
    return existing[index] ?? pick((t) => topicKey(t.topic) === name && topicKey(t.unit) === unit);
  });
  return slots.map((slot, index) => ({
    ...slot, curriculumTopicId: exact[index] ?? pick((t) => topicKey(t.topic) === topicKey(slot.topic)),
  }));
}

/** Dağıtılmış satırlar → PlanItem kayıtları (ilerleme boş). */
export const newRows = (planId: string, slots: Slot[]) =>
  slots.map((s) => ({ planId, order: s.order, topic: s.topic, unit: s.unit, week: s.week, endWeek: s.endWeek, curriculumTopicId: s.curriculumTopicId }));

/**
 * Metin + başlangıç → bağlı satırlar: konular sınıfın tatillerine göre haftalara dağıtılır, müfredata bağlanır.
 * `previous`: önceki satırların kazanım bağı (aynı ünite + konu adı korunur; kopya ve kurum taşıma kullanır).
 */
export async function buildSlots(ownerId: string, classroomId: string, subject: string, year: number, source: string, startDate: string,
  curriculumLevelId: string | null = null, previous: { topic: string; unit: string; curriculumTopicId: string | null }[] = [],
  db: Prisma.TransactionClient = prisma,
) {
  const slots = layoutPlan(parseSource(source), startDate, await holidayRanges(ownerId, classroomId, year, db));
  const known = new Map(previous.map((item) => [`${topicKey(item.unit)}|${topicKey(item.topic)}`, item.curriculumTopicId]));
  return linkSlots(ownerId, classroomId, subject, slots.map((s) => ({
    ...s, curriculumTopicId: known.get(`${topicKey(s.unit)}|${topicKey(s.topic)}`),
  })), curriculumLevelId, db);
}

async function checkCurriculumSelection(ownerId: string, subject: string, levelId: string | null, db: Prisma.TransactionClient) {
  if (levelId && !(await curriculumForClass(ownerId, subject, "", levelId, db)).length) {
    throw invalid("Seçilen müfredat seti bu derse ait değil ya da kaldırılmış.");
  }
}

/**
 * Eğitim yılının plan özeti: ders programındaki her (sınıf, ders) çifti ve programda olmasa da
 * oluşturulmuş planlar, ilerlemeleriyle. `classroomId` verilirse yalnızca o sınıf.
 */
export async function planOverview(ownerId: string, year: number, today: string, classroomId?: string) {
  const configured = await academicYearByNumber(ownerId, year);
  const [slots, plans] = await Promise.all([
    listSlots(ownerId, { classroomId, academicYearId: configured?.id ?? null }),
    prisma.lessonPlan.findMany({
      where: { ownerId, year, ...(classroomId ? { classroomId } : {}) },
      include: { classroom: { select: { name: true } }, items: { select: { week: true, endWeek: true, doneDate: true } } },
    }),
  ]);
  const rows = new Map<string, { classroomId: string; classroom: string; subject: string; teachers: string[]; weekly: number; plan: { id: string; progress: ReturnType<typeof planProgress> } | null }>();
  const key = (c: string, s: string) => `${c}|${s}`;
  for (const sl of slots) {
    const k = key(sl.classroomId, sl.subject);
    const r = rows.get(k) ?? { classroomId: sl.classroomId, classroom: sl.classroom.name, subject: sl.subject, teachers: [], weekly: 0, plan: null };
    r.weekly++;
    if (!r.teachers.includes(sl.teacher.name)) r.teachers.push(sl.teacher.name);
    rows.set(k, r);
  }
  for (const p of plans) {
    const k = key(p.classroomId, p.subject);
    const r = rows.get(k) ?? { classroomId: p.classroomId, classroom: p.classroom.name, subject: p.subject, teachers: [], weekly: 0, plan: null };
    r.plan = { id: p.id, progress: planProgress(p.items, today) };
    rows.set(k, r);
  }
  return [...rows.values()].sort((a, b) => a.classroom.localeCompare(b.classroom, "tr", { numeric: true }) || a.subject.localeCompare(b.subject, "tr"));
}

/** Plan detayı (sayfa için): konular, ilerleme ve dağıtımda kullanılan tatiller. Yoksa null. */
export async function findPlan(ownerId: string, id: string) {
  const plan = await prisma.lessonPlan.findFirst({
    where: { id, ownerId },
    include: {
      classroom: { select: { id: true, name: true, level: true } },
      curriculumLevel: { select: { name: true } },
      items: { orderBy: { order: "asc" } },
    },
  });
  if (!plan) return null;
  return { ...plan, holidays: await holidayRanges(ownerId, plan.classroomId, plan.year) };
}

/** Öğrencinin dersleri için yıllık plan ve işlenme tarihleri. */
export async function examTopicPlans(ownerId: string, classroomIds: string[], year: number) {
  if (!classroomIds.length) return [];
  return prisma.lessonPlan.findMany({
    where: { ownerId, year, classroomId: { in: classroomIds } },
    select: {
      classroomId: true,
      subject: true,
      curriculumLevel: { select: { name: true } },
      items: { orderBy: { order: "asc" }, select: { topic: true, doneDate: true, curriculumTopicId: true } },
    },
  });
}

async function ownedPlan(ownerId: string, id: string, db: Prisma.TransactionClient = prisma) {
  const p = await db.lessonPlan.findFirst({ where: { id, ownerId }, include: { items: true } });
  if (!p) throw notFound("Plan bulunamadı.");
  return p;
}

export async function createPlan(ownerId: string, input: unknown) {
  const { classroomId, subject: typed, year, startDate, source, curriculumLevelId } = parse(PlanCreateInput, input);
  return prisma.$transaction(async (tx) => {
    const classroom = await getClassroom(ownerId, classroomId, tx);
    if (!(await startInYear(ownerId, startDate, year, tx))) throw invalid(START_MSG);
    const configured = await academicYearByNumber(ownerId, year, tx);
    if (classroom.academicYearId && classroom.academicYearId !== configured?.id) throw invalid("Sınıf seçilen eğitim yılına ait değil.");
    const { name: subject, id: subjectId } = await resolveSubject(ownerId, typed, undefined, tx);
    await checkCurriculumSelection(ownerId, subject, curriculumLevelId, tx);
    const slots = await buildSlots(ownerId, classroomId, subject, year, source, startDate, curriculumLevelId, [], tx);
    if (await tx.lessonPlan.findFirst({ where: { ownerId, classroomId, year, OR: [{ subject }, { subjectId }] }, select: { id: true } })) {
      throw conflict("Bu sınıfın bu ders için bu yıla ait planı zaten var.");
    }
    const plan = await tx.lessonPlan.create({ data: { ownerId, classroomId, subject, subjectId, year, startDate, source, curriculumLevelId } });
    await tx.planItem.createMany({ data: newRows(plan.id, slots) });
    return plan;
  });
}

/**
 * Metni ya da başlangıcı değiştirir; konular yeniden dağıtılır. Var olan satırlar yerinde
 * güncellenir (aynı müfredat konusu, yoksa aynı ünite + konu adı, yoksa aynı konu adı), böylece "işlendi" bilgisi,
 * yoklama bağı ve konuya bağlı değerlendirmeler korunur. Karşılığı kalmayan satırlar silinir.
 */
export async function updatePlan(ownerId: string, id: string, input: unknown) {
  const b = parse(PlanUpdateInput, input);
  await prisma.$transaction(async (tx) => {
    const plan = await ownedPlan(ownerId, id, tx);
    const startDate = b.startDate ?? plan.startDate;
    const source = b.source ?? plan.source;
    if (!(await startInYear(ownerId, startDate, plan.year, tx))) throw invalid(START_MSG);
    const curriculumLevelId = b.curriculumLevelId === undefined ? plan.curriculumLevelId : b.curriculumLevelId;
    if (curriculumLevelId !== plan.curriculumLevelId) await checkCurriculumSelection(ownerId, plan.subject, curriculumLevelId, tx);
    const previous = curriculumLevelId === plan.curriculumLevelId ? plan.items : [];
    const slots = await buildSlots(ownerId, plan.classroomId, plan.subject, plan.year, source, startDate, curriculumLevelId, previous, tx);

    const left = [...plan.items].sort((a, b) => a.order - b.order);
    const take = (test: (i: (typeof left)[number]) => boolean) => {
      const at = left.findIndex(test);
      return at < 0 ? null : left.splice(at, 1)[0];
    };
    const matched = slots.map((s) => s.curriculumTopicId ? take((i) => i.curriculumTopicId === s.curriculumTopicId) : null);
    slots.forEach((s, n) => {
      matched[n] ??= take((i) => topicKey(i.topic) === topicKey(s.topic) && topicKey(i.unit) === topicKey(s.unit)) ?? take((i) => topicKey(i.topic) === topicKey(s.topic));
    });
    const fresh = slots.filter((_, n) => !matched[n]);
    for (const [n, slot] of slots.entries()) {
      const item = matched[n];
      if (item) {
        const { order, topic, unit, week, endWeek, curriculumTopicId } = slot;
        await tx.planItem.update({ where: { id: item.id }, data: { order, topic, unit, week, endWeek, curriculumTopicId } });
      }
    }
    await tx.planItem.deleteMany({ where: { id: { in: left.map((i) => i.id) } } });
    await tx.planItem.createMany({ data: newRows(plan.id, fresh) });
    await tx.lessonPlan.update({ where: { id: plan.id }, data: { startDate, source, curriculumLevelId } });
  }, { timeout: 30_000 });
}

/** Müfredat kaydedilince (konu eklendi / adı değişti) o dersin planlarındaki bağları tazeler; dağıtıma dokunmaz. */
export async function relinkPlans(ownerId: string, subject: string, tx: Prisma.TransactionClient, classroomId?: string) {
  const plans = await tx.lessonPlan.findMany({ where: { ownerId, classroomId }, include: { items: true } });
  for (const plan of plans.filter((p) => sameSubject(p.subject, subject))) {
    const items = [...plan.items].sort((a, b) => a.order - b.order);
    const linked = await linkSlots(ownerId, plan.classroomId, plan.subject, items, plan.curriculumLevelId, tx);
    for (const [i, item] of items.entries()) {
      const { curriculumTopicId } = linked[i];
      if (curriculumTopicId !== item.curriculumTopicId) await tx.planItem.update({ where: { id: item.id }, data: { curriculumTopicId } });
    }
  }
}

export async function deletePlan(ownerId: string, id: string) {
  const plan = await ownedPlan(ownerId, id);
  await prisma.lessonPlan.delete({ where: { id: plan.id } });
}

/** Planı başka sınıflara kopyalar (aynı ders ve yıl). O sınıfta zaten plan varsa atlanır. */
export async function copyPlan(ownerId: string, id: string, input: unknown) {
  const { classroomIds } = parse(PlanCopyInput, input);
  return prisma.$transaction(async (tx) => {
    const { classroomId, subject, subjectId, year, source, startDate, curriculumLevelId, items } = await ownedPlan(ownerId, id, tx);
    const configured = await academicYearByNumber(ownerId, year, tx);
    const classes = new Map((await classroomsOf(ownerId, { academicYearId: configured?.id ?? null }, tx)).map((c) => [c.id, c.name]));
    const created: string[] = [];
    const skipped: string[] = [];
    for (const cid of classroomIds) {
      const name = classes.get(cid);
      if (!name || cid === classroomId) continue;
      const exists = await tx.lessonPlan.findFirst({ where: { ownerId, classroomId: cid, year, OR: [{ subject }, ...(subjectId ? [{ subjectId }] : [])] } });
      if (exists) {
        skipped.push(name);
        continue;
      }
      const slots = await buildSlots(ownerId, cid, subject, year, source, startDate, curriculumLevelId, items, tx);
      const copy = await tx.lessonPlan.create({
        data: { ownerId, classroomId: cid, subject, subjectId, year, startDate, source, curriculumLevelId },
      });
      await tx.planItem.createMany({ data: newRows(copy.id, slots) });
      created.push(name);
    }
    return { created, skipped };
  }, { timeout: 30_000 });
}

/** Konuyu işlendi / işlenmedi olarak işaretler. */
/** `opts.teacherId`: öğretmen oturumu; yalnızca girdiği sınıf + dersin planına işaret koyabilir. */
export async function setTopicDone(ownerId: string, itemId: string, input: unknown, opts: { teacherId?: string } = {}) {
  const { done, date, sessionId } = parse(TopicDoneInput, input);
  const item = await prisma.planItem.findFirst({ where: { id: itemId, plan: { ownerId } }, include: { plan: { select: { classroomId: true, subject: true } } } });
  if (!item) throw notFound("Konu bulunamadı.");
  if (opts.teacherId && !(await teachesSubject(ownerId, opts.teacherId, item.plan.classroomId, item.plan.subject))) throw notFound("Konu bulunamadı.");
  await prisma.planItem.update({
    where: { id: item.id },
    data: done ? { doneDate: date, sessionId } : { doneDate: null, sessionId: null },
  });
}

/**
 * Yıl ortasında kurulan ya da hiç işaretlenmemiş plan için: son haftası geçmiş, işaretlenmemiş konuları işlendi sayar.
 * İşlendiği gün, konunun son haftasının Cuma'sıdır (bugünü geçmez). Geri almak için dönen kimlikler `undoTopicsDone`'a verilir.
 */
export async function markPastTopicsDone(ownerId: string, id: string, today: string) {
  const plan = await ownedPlan(ownerId, id);
  const thisWeek = mondayOf(today);
  const due = plan.items.filter((i) => !i.doneDate && i.endWeek < thisWeek);
  await prisma.$transaction(due.map((i) => {
    const friday = addDays(i.endWeek, 4);
    return prisma.planItem.update({ where: { id: i.id }, data: { doneDate: friday < today ? friday : today } });
  }));
  return { ids: due.map((i) => i.id) };
}

const UndoDoneInput = z.object({ ids: field.ids("Geri alınacak konu yok.") });

/** `markPastTopicsDone`'u geri alır: verilen konuların işaretini kaldırır (yalnız bu planın konuları). */
export async function undoTopicsDone(ownerId: string, id: string, input: unknown) {
  const { ids } = parse(UndoDoneInput, input);
  const plan = await ownedPlan(ownerId, id);
  await prisma.planItem.updateMany({ where: { planId: plan.id, id: { in: ids } }, data: { doneDate: null, sessionId: null } });
}

/**
 * Yoklama ekranı için: sınıf + dersin o tarihe ait planından, o gün işaretlenenler ve sıradaki
 * işlenmemiş konular (en fazla `limit`); `others`: kalan işlenmemiş konular (arayarak seçmek için);
 * `extras`: o gün işlenen plan dışı konular. Plan yoksa `planId: null`, yalnız `extras` dolu olabilir.
 */
export async function topicsForLesson(ownerId: string, classroomId: string, subject: string, date: string, limit = 5) {
  const [plan, dayExtras] = await Promise.all([
    academicYearForDate(ownerId, date).then((y) => prisma.lessonPlan.findFirst({
      where: { ownerId, classroomId, subject, year: y?.year ?? schoolYearOf(date) },
      include: { items: { orderBy: { order: "asc" } } },
    })),
    extraTopicsBetween(ownerId, classroomId, date, date, subject),
  ]);
  const extras = dayExtras.map((x) => ({ id: x.id, topic: x.topic }));
  if (!plan) return { planId: null, items: [], others: [], extras };
  // Paralel ünitelerde aynı haftanın konuları yan yana gelsin diye hafta sırasıyla
  const items = byWeek(plan.items);
  const today = items.filter((i) => i.doneDate === date);
  const open = items.filter((i) => !i.doneDate);
  const next = open.slice(0, limit);
  return {
    planId: plan.id,
    items: [...today, ...next].map((i) => ({ id: i.id, topic: i.topic, unit: i.unit, week: i.week, endWeek: i.endWeek, doneDate: i.doneDate, state: itemState(i, date) })),
    others: open.slice(limit).map((i) => ({ id: i.id, topic: i.topic, unit: i.unit })),
    extras,
  };
}

export type ClassTopics = {
  subject: string;
  /** Dönemde işlendi diye işaretlenenler ve plan dışı işlenenler (işlenme sırasıyla) */
  done: { topic: string; outcome: string; date: string }[];
  /** Dönem sonu itibarıyla sıradaki işlenmemiş konu ve aynı haftaya planlanmış paralel konular */
  next: { topic: string; outcome: string }[];
};

/**
 * Veli raporu için sınıfın ders ders konu özeti: [from, to] arasında işlendi diye işaretlenen konular
 * ve sıradaki konular. Kazanım, konu müfredata bağlıysa müfredattan gelir. Sınıf düzeyinde bilgidir;
 * öğrencinin o konuyu öğrenip öğrenmediğini söylemez. Planı olmayan ya da gösterecek konusu olmayan ders listede yer almaz.
 */
export async function classTopicsForPeriod(ownerId: string, classroomId: string, from: string, to: string): Promise<ClassTopics[]> {
  const [first, last] = await Promise.all([academicYearForDate(ownerId, from), academicYearForDate(ownerId, to)]);
  const lastYear = last?.year ?? schoolYearOf(to);
  const [plans, extras] = await Promise.all([
    prisma.lessonPlan.findMany({
      where: { ownerId, classroomId, year: { in: [...new Set([first?.year ?? schoolYearOf(from), lastYear])] } },
      include: { items: { orderBy: { order: "asc" }, include: { curriculumTopic: { select: { outcome: true } } } } },
    }),
    extraTopicsBetween(ownerId, classroomId, from, to),
  ]);
  const bySubject = new Map<string, ClassTopics>();
  for (const plan of plans) {
    const entry = bySubject.get(plan.subject) ?? { subject: plan.subject, done: [], next: [] };
    bySubject.set(plan.subject, entry);
    const outcome = (i: (typeof plan.items)[number]) => i.curriculumTopic?.outcome ?? "";
    for (const i of plan.items) {
      if (i.doneDate && i.doneDate >= from && i.doneDate <= to) entry.done.push({ topic: i.topic, outcome: outcome(i), date: i.doneDate });
    }
    if (plan.year !== lastYear) continue;
    // Dönem sonunda henüz işlenmemiş olanlar (sonradan işaretlenenler de dönem itibarıyla işlenmemiş sayılır)
    const open = byWeek(plan.items).filter((i) => !i.doneDate || i.doneDate > to);
    entry.next = open.filter((i) => i.week === open[0]?.week).slice(0, 3).map((i) => ({ topic: i.topic, outcome: outcome(i) }));
  }
  for (const x of extras) {
    const entry = bySubject.get(x.subject) ?? { subject: x.subject, done: [], next: [] };
    bySubject.set(x.subject, entry);
    entry.done.push({ topic: x.topic, outcome: "", date: x.date });
  }
  return [...bySubject.values()]
    .map((e) => ({ ...e, done: e.done.sort((a, b) => a.date.localeCompare(b.date)) }))
    .filter((e) => e.done.length || e.next.length)
    .sort((a, b) => a.subject.localeCompare(b.subject, "tr"));
}

/** Plan editörü için: sınıflar, sınıf başına ders adları (Yönetim → Dersler) ve yılın tatilleri. */
export async function planEditorData(ownerId: string, year: number) {
  const configured = await academicYearByNumber(ownerId, year);
  const range = configured ? { from: configured.startsOn, to: configured.endsOn } : schoolYearRange(year);
  const { from, to } = range;
  const [classrooms, courses, holidays] = await Promise.all([
    classroomsOf(ownerId, { academicYearId: configured?.id ?? null }),
    listCourses(ownerId, { academicYearId: configured?.id ?? null }),
    prisma.calendarEvent.findMany({
      where: { ownerId, kind: "HOLIDAY", startDate: { lte: to }, endDate: { gte: from } },
      select: { startDate: true, endDate: true, classroomId: true },
    }),
  ]);
  const subjectsByClass: Record<string, string[]> = {};
  for (const c of courses) (subjectsByClass[c.classroomId] ??= []).push(c.name);
  return {
    classrooms: classrooms.map((c) => ({ id: c.id, name: c.name, level: c.level })),
    subjectsByClass,
    range,
    holidays: holidays.map((h) => ({ start: h.startDate, end: h.endDate, classroomId: h.classroomId })),
  };
}

/**
 * Verilen (sınıf, ders) çiftlerinin bu eğitim yılındaki planları: ilerleme, bu hafta plana göre
 * işlenecek konular ve sıradaki işlenmemiş konu. Planı olmayan çift `plan: null` döner.
 */
export async function plansForPairs<T extends { classroomId: string; subject: string }>(ownerId: string, pairs: T[], today: string) {
  const thisWeek = mondayOf(today);
  const year = (await academicYearForDate(ownerId, today))?.year ?? schoolYearOf(today);
  const plans = await prisma.lessonPlan.findMany({
    where: { ownerId, year, classroomId: { in: [...new Set(pairs.map((p) => p.classroomId))] } },
    include: { items: { orderBy: { order: "asc" } } },
  });
  return pairs.map((pair) => {
    const plan = plans.find((p) => p.classroomId === pair.classroomId && p.subject === pair.subject);
    if (!plan) return { ...pair, plan: null };
    const thisWeekTopics = plan.items.filter((i) => i.week <= thisWeek && thisWeek <= i.endWeek);
    const next = byWeek(plan.items).find((i) => !i.doneDate);
    return {
      ...pair,
      plan: {
        id: plan.id,
        progress: planProgress(plan.items, today),
        thisWeek: thisWeekTopics.map((i) => ({ topic: i.topic, done: !!i.doneDate })),
        next: next ? { topic: next.topic, week: next.week } : null,
      },
    };
  });
}

/** Plan satırı (bağlı olduğu sınıf ve dersle); yoksa / başka kurumunsa null. Değerlendirmeyi konuya bağlarken kullanılır. */
export async function findPlanItem(ownerId: string, itemId: string) {
  const i = await prisma.planItem.findFirst({ where: { id: itemId, plan: { ownerId } }, include: { plan: { select: { classroomId: true, subject: true } } } });
  return i ? { id: i.id, topic: i.topic, classroomId: i.plan.classroomId, subject: i.plan.subject } : null;
}

/** Sınıfın yıllık plan ve plan dışı konu sayısı (arşivleme kararı için: kaydı olan sınıf silinmez). */
export async function planCountForClassroom(ownerId: string, classroomId: string, db: Prisma.TransactionClient = prisma) {
  const where = { ownerId, classroomId };
  return (await db.lessonPlan.count({ where })) + (await db.extraTopic.count({ where }));
}

const YearTemplateInput = z.object({ source: field.id("Kaynak sınıfı seçin."), target: field.id("Hedef sınıfı seçin.") });

/** Yeni yıla program ve konu listesi kopyalar. Plandaki ilerleme ve oturumlar kaynakta kalır. */
export async function copyAcademicYearTemplates(ownerId: string, yearId: string, input: unknown) {
  const { source, target } = parse(YearTemplateInput, input);
  const [active, year, sourceClass, targetClass] = await Promise.all([
    activeAcademicYear(ownerId),
    prisma.academicYear.findFirst({ where: { ownerId, id: yearId } }),
    getClassroom(ownerId, source),
    getClassroom(ownerId, target),
  ]);
  if (!active || !year || year.startsOn <= active.endsOn || sourceClass.academicYearId !== active.id ||
      targetClass.academicYearId !== year.id || sourceClass.archivedAt || targetClass.archivedAt) {
    throw invalid("Şablonlar aktif yıldan sonraki bir yılın sınıfına kopyalanabilir.");
  }
  const [programme, plans] = await Promise.all([
    prepareClassProgramme(ownerId, source, target),
    prisma.lessonPlan.findMany({
      where: { ownerId, classroomId: source, year: active.year },
      select: {
        subject: true, subjectId: true, source: true, curriculumLevelId: true,
        items: { select: { topic: true, unit: true, curriculumTopicId: true } },
      },
    }),
  ]);
  return prisma.$transaction(async (tx) => {
    const current = await activeAcademicYear(ownerId, tx);
    if (current?.id !== active.id) throw conflict("Aktif yıl değişti. Şablonları yeniden seçin.");
    await writeClassProgramme(tx, ownerId, target, programme);
    const existing = await tx.lessonPlan.findMany({ where: { ownerId, classroomId: target, year: year.year }, select: { subject: true, subjectId: true } });
    for (const { items, ...plan } of plans) {
      if (existing.some((p) => p.subject === plan.subject || (plan.subjectId && p.subjectId === plan.subjectId))) continue;
      const slots = await buildSlots(ownerId, target, plan.subject, year.year, plan.source, year.startsOn, plan.curriculumLevelId, items, tx);
      const copy = await tx.lessonPlan.create({ data: { ...plan, ownerId, classroomId: target, year: year.year, startDate: year.startsOn } });
      await tx.planItem.createMany({ data: newRows(copy.id, slots) });
    }
  }, { timeout: 25_000 });
}

/**
 * Sınıfın bu yılki planlarının satırları, ders ders (hafta sırasıyla). Ezber parçasını plan konusundan seçmek için;
 * `endWeek`: konunun son haftasının pazartesisi.
 */
export async function classPlanItems(ownerId: string, classroomId: string, date: string) {
  const plans = await prisma.lessonPlan.findMany({
    where: { ownerId, classroomId, year: (await academicYearForDate(ownerId, date))?.year ?? schoolYearOf(date) },
    include: { items: { orderBy: { order: "asc" } } },
    orderBy: { subject: "asc" },
  });
  return plans.map((p) => ({
    subject: p.subject,
    items: byWeek(p.items).map((i) => ({ id: i.id, topic: i.topic, unit: i.unit, endWeek: i.endWeek ?? i.week })),
  }));
}
