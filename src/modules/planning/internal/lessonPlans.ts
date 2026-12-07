import { prisma } from "@/shared/db";
import { conflict, invalid, notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { classroomsOf, getClassroom } from "@/modules/enrollment/server";
import { listCourses, listSlots, teachesSubject } from "@/modules/schedule/server";
import { topicKey } from "@/modules/curriculum";
import { curriculumForClass } from "@/modules/curriculum/server";
import { resolveSubject } from "@/modules/catalog/server";
import { schoolYearOf, schoolYearRange } from "../calendar";
import { byWeek, itemState, layoutPlan, mondayOf, parsePlan, planProgress, type PlanSlot, type Range } from "../plan";

/** Planın dağıtımında atlanacak tatiller: kurum geneli + o sınıfa ait tatil etkinlikleri. */
export async function holidayRanges(ownerId: string, classroomId: string, year: number): Promise<Range[]> {
  const { from, to } = schoolYearRange(year);
  const list = await prisma.calendarEvent.findMany({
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
function startInYear(startDate: string, year: number) {
  const { from, to } = schoolYearRange(year);
  return startDate >= from && startDate <= to;
}

const PlanCreateInput = z
  .object({
    subject: field.text(200, "Ders adı gerekli."),
    year: field.int(2000, 2100, "Geçersiz eğitim yılı."),
    classroomId: field.id("Sınıf bulunamadı."),
    startDate: startDateField,
    source: z.string().default(""),
  })
  .refine((p) => startInYear(p.startDate, p.year), START_MSG);

/** Düzenleme: gönderilmeyen alan planın kayıtlı değerinde kalır. */
const PlanUpdateInput = z.object({
  startDate: startDateField.nullish(),
  source: z.string().nullish(),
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
async function linkSlots(ownerId: string, classroomId: string, subject: string, slots: PlanSlot[]): Promise<Slot[]> {
  const level = (await prisma.classroom.findFirst({ where: { id: classroomId, ownerId }, select: { level: true } }))?.level ?? "";
  const topics = await curriculumForClass(ownerId, subject, level);
  const used = new Set<string>();
  const pick = (test: (t: (typeof topics)[number]) => boolean) => {
    const t = topics.find((x) => !used.has(x.id) && test(x));
    if (t) used.add(t.id);
    return t?.id ?? null;
  };
  return slots.map((s) => {
    const k = topicKey(s.topic);
    const u = topicKey(s.unit);
    return { ...s, curriculumTopicId: pick((t) => topicKey(t.topic) === k && topicKey(t.unit) === u) ?? pick((t) => topicKey(t.topic) === k) };
  });
}

const newRows = (planId: string, slots: Slot[]) =>
  slots.map((s) => ({ planId, order: s.order, topic: s.topic, unit: s.unit, week: s.week, endWeek: s.endWeek, curriculumTopicId: s.curriculumTopicId }));

/** Metin + başlangıç → bağlı satırlar. */
async function buildSlots(ownerId: string, classroomId: string, subject: string, year: number, source: string, startDate: string) {
  const slots = layoutPlan(parseSource(source), startDate, await holidayRanges(ownerId, classroomId, year));
  return linkSlots(ownerId, classroomId, subject, slots);
}

/**
 * Eğitim yılının plan özeti: ders programındaki her (sınıf, ders) çifti ve programda olmasa da
 * oluşturulmuş planlar, ilerlemeleriyle. `classroomId` verilirse yalnızca o sınıf.
 */
export async function planOverview(ownerId: string, year: number, today: string, classroomId?: string) {
  const [slots, plans] = await Promise.all([
    listSlots(ownerId, classroomId ? { classroomId } : {}),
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
    include: { classroom: { select: { id: true, name: true } }, items: { orderBy: { order: "asc" } } },
  });
  if (!plan) return null;
  return { ...plan, holidays: await holidayRanges(ownerId, plan.classroomId, plan.year) };
}

async function ownedPlan(ownerId: string, id: string) {
  const p = await prisma.lessonPlan.findFirst({ where: { id, ownerId }, include: { items: true } });
  if (!p) throw notFound("Plan bulunamadı.");
  return p;
}

export async function createPlan(ownerId: string, input: unknown) {
  const { classroomId, subject: typed, year, startDate, source } = parse(PlanCreateInput, input);
  try {
    await getClassroom(ownerId, classroomId);
  } catch {
    throw invalid("Sınıf bulunamadı.");
  }
  // Ders kataloğa bağlanır; ad katalogdaki yazılış olur
  const { name: subject, id: subjectId } = await resolveSubject(ownerId, typed);
  const slots = await buildSlots(ownerId, classroomId, subject, year, source, startDate);
  if (await prisma.lessonPlan.findFirst({ where: { ownerId, classroomId, year, OR: [{ subject }, { subjectId }] }, select: { id: true } })) {
    throw conflict("Bu sınıfın bu ders için bu yıla ait planı zaten var.");
  }
  // Plan ve satırları birlikte yazılır: satırlar yazılamazsa satırsız plan kalmaz
  return prisma.$transaction(async (tx) => {
    const plan = await tx.lessonPlan.create({ data: { ownerId, classroomId, subject, subjectId, year, startDate, source } });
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
  const plan = await ownedPlan(ownerId, id);
  const startDate = b.startDate ?? plan.startDate;
  const source = b.source ?? plan.source;
  if (!startInYear(startDate, plan.year)) throw invalid(START_MSG);
  const slots = await buildSlots(ownerId, plan.classroomId, plan.subject, plan.year, source, startDate);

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
  await prisma.$transaction([
    ...slots.flatMap((s, n) => {
      const item = matched[n];
      return item
        ? [prisma.planItem.update({ where: { id: item.id }, data: { order: s.order, topic: s.topic, unit: s.unit, week: s.week, endWeek: s.endWeek, curriculumTopicId: s.curriculumTopicId } })]
        : [];
    }),
    prisma.planItem.deleteMany({ where: { id: { in: left.map((i) => i.id) } } }),
    prisma.planItem.createMany({ data: newRows(plan.id, fresh) }),
    prisma.lessonPlan.update({ where: { id: plan.id }, data: { startDate, source } }),
  ]);
}

/** Müfredat kaydedilince (konu eklendi / adı değişti) o dersin planlarındaki bağları tazeler; dağıtıma dokunmaz. */
export async function relinkPlans(ownerId: string, subject: string) {
  const plans = await prisma.lessonPlan.findMany({ where: { ownerId }, include: { items: true } });
  for (const p of plans.filter((x) => x.subject === subject || topicKey(x.subject) === topicKey(subject))) {
    const items = [...p.items].sort((a, b) => a.order - b.order);
    const linked = await linkSlots(ownerId, p.classroomId, p.subject, items);
    const updates = items.flatMap((it, n) =>
      linked[n].curriculumTopicId !== it.curriculumTopicId ? [prisma.planItem.update({ where: { id: it.id }, data: { curriculumTopicId: linked[n].curriculumTopicId } })] : [],
    );
    if (updates.length) await prisma.$transaction(updates);
  }
}

export async function deletePlan(ownerId: string, id: string) {
  const plan = await ownedPlan(ownerId, id);
  await prisma.lessonPlan.delete({ where: { id: plan.id } });
}

/** Planı başka sınıflara kopyalar (aynı ders ve yıl). O sınıfta zaten plan varsa atlanır. */
export async function copyPlan(ownerId: string, id: string, input: unknown) {
  const { classroomIds } = parse(PlanCopyInput, input);
  const plan = await ownedPlan(ownerId, id);
  const classes = new Map((await classroomsOf(ownerId)).map((c) => [c.id, c.name]));
  const created: string[] = [];
  const skipped: string[] = [];
  for (const cid of classroomIds) {
    const name = classes.get(cid);
    if (!name || cid === plan.classroomId) continue;
    const exists = await prisma.lessonPlan.findUnique({
      where: { ownerId_classroomId_subject_year: { ownerId, classroomId: cid, subject: plan.subject, year: plan.year } },
    });
    if (exists) {
      skipped.push(name);
      continue;
    }
    const slots = await buildSlots(ownerId, cid, plan.subject, plan.year, plan.source, plan.startDate);
    const copy = await prisma.lessonPlan.create({
      data: { ownerId, classroomId: cid, subject: plan.subject, subjectId: plan.subjectId, year: plan.year, startDate: plan.startDate, source: plan.source },
    });
    await prisma.planItem.createMany({ data: newRows(copy.id, slots) });
    created.push(name);
  }
  return { created, skipped };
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
 * Yoklama ekranı için: sınıf + dersin o tarihe ait planından, o gün işaretlenenler ve sıradaki
 * işlenmemiş konular (en fazla `limit`). Plan yoksa null.
 */
export async function topicsForLesson(ownerId: string, classroomId: string, subject: string, date: string, limit = 5) {
  const plan = await prisma.lessonPlan.findFirst({
    where: { ownerId, classroomId, subject, year: schoolYearOf(date) },
    include: { items: { orderBy: { order: "asc" } } },
  });
  if (!plan) return null;
  // Paralel ünitelerde aynı haftanın konuları yan yana gelsin diye hafta sırasıyla
  const items = byWeek(plan.items);
  const today = items.filter((i) => i.doneDate === date);
  const next = items.filter((i) => !i.doneDate).slice(0, limit);
  return {
    planId: plan.id,
    items: [...today, ...next].map((i) => ({ id: i.id, topic: i.topic, unit: i.unit, week: i.week, endWeek: i.endWeek, doneDate: i.doneDate, state: itemState(i, date) })),
  };
}

export type ClassTopics = {
  subject: string;
  /** Dönemde işlendi diye işaretlenenler (işlenme sırasıyla) */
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
  const lastYear = schoolYearOf(to);
  const plans = await prisma.lessonPlan.findMany({
    where: { ownerId, classroomId, year: { in: [...new Set([schoolYearOf(from), lastYear])] } },
    include: { items: { orderBy: { order: "asc" }, include: { curriculumTopic: { select: { outcome: true } } } } },
  });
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
  return [...bySubject.values()]
    .map((e) => ({ ...e, done: e.done.sort((a, b) => a.date.localeCompare(b.date)) }))
    .filter((e) => e.done.length || e.next.length)
    .sort((a, b) => a.subject.localeCompare(b.subject, "tr"));
}

/** Plan editörü için: sınıflar, sınıf başına ders adları (Yönetim → Dersler) ve yılın tatilleri. */
export async function planEditorData(ownerId: string, year: number) {
  const { from, to } = schoolYearRange(year);
  const [classrooms, courses, holidays] = await Promise.all([
    classroomsOf(ownerId),
    listCourses(ownerId),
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
    holidays: holidays.map((h) => ({ start: h.startDate, end: h.endDate, classroomId: h.classroomId })),
  };
}

/**
 * Verilen (sınıf, ders) çiftlerinin bu eğitim yılındaki planları: ilerleme, bu hafta plana göre
 * işlenecek konular ve sıradaki işlenmemiş konu. Planı olmayan çift `plan: null` döner.
 */
export async function plansForPairs<T extends { classroomId: string; subject: string }>(ownerId: string, pairs: T[], today: string) {
  const thisWeek = mondayOf(today);
  const plans = await prisma.lessonPlan.findMany({
    where: { ownerId, year: schoolYearOf(today), classroomId: { in: [...new Set(pairs.map((p) => p.classroomId))] } },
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

/** Sınıfın yıllık plan sayısı (arşivleme kararı için: planı olan sınıf silinmez). */
export async function planCountForClassroom(ownerId: string, classroomId: string) {
  return prisma.lessonPlan.count({ where: { ownerId, classroomId } });
}
