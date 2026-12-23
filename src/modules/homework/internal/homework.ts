import type { Prisma } from "@prisma/client";
import { atNoon } from "@/shared/date";
import { prisma } from "@/shared/db";
import { invalid, notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { getClassroom, listStudents } from "@/modules/enrollment/server";
import { teachesSubject } from "@/modules/schedule/server";
import { resolveSubject } from "@/modules/catalog/server";
import { requireCapability } from "@/modules/identity/server";
import { HOMEWORK, HOMEWORK_KINDS, ITEMS_PER_ENTRY, assigneeLabel, currentRounds, emptyCounts, isMemorizationDebt, tally, type StatusCounts } from "../labels";

/** `teacherId`: öğretmen oturumu; yalnızca girdiği sınıf + dersin ödevleri. */
export type Opts = { teacherId?: string };

export async function assertTeaches(ownerId: string, opts: Opts, classroomId: string, subject: string, creating = false) {
  if (!opts.teacherId || (await teachesSubject(ownerId, opts.teacherId, classroomId, subject))) return;
  throw creating ? invalid("Yalnızca girdiğiniz derslere ödev verebilirsiniz.") : notFound("Ödev bulunamadı.");
}

/** Ezber parçası ve performans görevi, birimin o yeteneği açıksa verilir (yalnız arayüzde değil, burada da). Tür sonradan değişmez. */
const KIND_CAPABILITY = { MEMORIZATION: "memorization", PERFORMANCE_TASK: "performanceTasks" } as const;

export async function assertKindAllowed(ownerId: string, kind: string) {
  const capability = KIND_CAPABILITY[kind as keyof typeof KIND_CAPABILITY];
  if (capability) await requireCapability(ownerId, capability);
}

const REQUIRED = "Başlık ve teslim tarihi zorunludur.";
const LONG_ITEM = "Yapılacaklar maddesi en fazla 200 karakter olabilir.";
export const itemText = z.string("Madde boş olamaz.").trim().min(1, "Madde boş olamaz.").max(200, LONG_ITEM);
/** Bir seferde eklenen maddeler. */
export const itemTexts = z.array(itemText).max(ITEMS_PER_ENTRY, `Bir seferde en fazla ${ITEMS_PER_ENTRY} madde eklenebilir.`).nullish().transform((v) => v ?? []);
const requiredText = z.string(REQUIRED).trim().min(1, REQUIRED);

/** Teslim günü: günün sonu. */
export const dueDay = field.ymd(REQUIRED).transform((d) => new Date(`${d}T23:59:00`));

/** Ödev formu (oluşturma/güncelleme). Teslim tarihi günün sonu (23:59) kabul edilir. */
const HomeworkInput = z.object({
  /** İsteğe bağlı: derse bağlı olmayan iş (ör. afiş tasarımı) boş kalır. Ezber parçasında zorunlu. */
  subject: field.optText(200),
  title: requiredText,
  description: z
    .string()
    .nullish()
    .transform((v) => v ?? ""),
  dueDate: dueDay,
});

const HomeworkCreateInput = HomeworkInput.extend({
  classroomId: z
    .string()
    .nullish()
    .transform((v) => v ?? ""),
  kind: z.enum(HOMEWORK_KINDS, "Geçersiz ödev türü.").default("HOMEWORK"),
  /** Plan satırının sahipliği rotada (planning) doğrulanır. */
  planItemId: z.string().max(40).nullish().transform((v) => v || null),
  planTopic: z.string().max(300).nullish().transform((v) => v ?? ""),
  /** Verilirse ödev yalnızca bu öğrencilere; yoksa bütün sınıfa. */
  studentIds: field.ids("Ödevin verileceği en az bir öğrenci seçin.").nullish(),
  /** Yapılacaklar listesi (isteğe bağlı; ezberde yok) */
  items: itemTexts,
});

const WITH_STUDENTS = { select: { studentId: true, status: true, student: { select: { firstName: true, lastName: true } } } } as const;

const StatusesInput = z.object({
  updates: z.array(
    z.object({
      studentId: z.string(),
      status: z.string().optional(),
      // Not 500 karakterle sınırlanır (kırpılır)
      note: z
        .string()
        .optional()
        .transform((v) => v?.slice(0, 500)),
    }),
    "Geçersiz istek.",
  ),
});

/** Ödevin dersi ders kataloğuna bağlanır; ad katalogdaki yazılış olur. Dersi olmayan ödev boş ad ve null ile durur. */
async function withSubject<T extends { subject: string }>(ownerId: string, data: T, kind: string) {
  if (!data.subject) {
    if (kind === "MEMORIZATION") throw invalid("Ezber parçasının dersini seçin.");
    return { ...data, subjectId: null };
  }
  const s = await resolveSubject(ownerId, data.subject);
  return { ...data, subject: s.name, subjectId: s.id };
}

/** Kurumun ödevi; yoksa / başka kurumunsa notFound("Ödev bulunamadı."). */
export async function ownHomework(ownerId: string, id: string) {
  const hw = await prisma.homework.findFirst({ where: { id, ownerId } });
  if (!hw) throw notFound("Ödev bulunamadı.");
  return hw;
}

/** Kurumun tüm ödevleri (teslim tarihine göre yeniden eskiye), öğrenci durumları ve kime verildiğiyle (`assignee`). */
export async function listHomework(ownerId: string) {
  const rows = await prisma.homework.findMany({
    where: { ownerId },
    orderBy: { dueDate: "desc" },
    include: { classroom: { select: { name: true } }, statuses: WITH_STUDENTS },
  });
  return rows.map((h) => ({ ...h, assignee: assigneeLabel(h.classroom.name, h.individual, h.statuses.map((s) => s.student)) }));
}

/** Ödevin verilebileceği öğrenciler (ek üyeler dahil, ada göre). */
export async function homeworkCandidates(ownerId: string, classroomId: string, subject: string, opts: Opts = {}) {
  const classroom = await getClassroom(ownerId, classroomId);
  await assertTeaches(ownerId, opts, classroom.id, subject, true);
  const students = await listStudents(ownerId, { inClass: classroom.id }, "name");
  return students.map((s) => ({ id: s.id, name: `${s.firstName} ${s.lastName}`, studentNo: s.studentNo }));
}

/**
 * Ödev ayrıntısı: sınıfı ve öğrenci listesi (roster). Roster = sınıfın güncel öğrencileri +
 * sınıftan ayrılmış olsa da durum kaydı olan öğrenciler (ada göre); kaydı olmayan PENDING sayılır.
 * Öğrenciye özel ödevde yalnızca durum kaydı olanlar.
 * `items`: yapılacaklar, maddeyi bitiren öğrencilerle. `rounds`: iş haftalara yayıldıysa bütün kontrolleri (sırayla).
 * `continued`: bu kontrolden sonra devam eden öğrencinin son kontrolü.
 * Yoksa / başka kurumunsa null.
 */
export async function findHomework(ownerId: string, id: string) {
  const hw = await prisma.homework.findFirst({ where: { id, ownerId }, include: {
    classroom: true, statuses: true,
    items: { orderBy: { order: "asc" }, select: { id: true, text: true, checks: { select: { studentId: true, doneAt: true } } } },
  } });
  if (!hw) return null;
  const inClass = hw.individual ? [] : await listStudents(ownerId, { inClass: hw.classroomId });
  const ids = [...new Set([...inClass.map((s) => s.id), ...hw.statuses.map((s) => s.studentId)])];
  const students = await listStudents(ownerId, { ids }, "name");
  const byStudent = new Map(hw.statuses.map((s) => [s.studentId, s]));
  const rounds = hw.seriesId
    ? await prisma.homework.findMany({
        where: { ownerId, seriesId: hw.seriesId },
        orderBy: [{ round: "asc" }, { dueDate: "asc" }],
        select: { id: true, round: true, dueDate: true, statuses: { select: { studentId: true, status: true } }, items: { select: { checks: { select: { studentId: true } } } } },
      })
    : [];
  const continued = new Map<string, { id: string; dueDate: Date }>();
  for (const r of rounds) if (r.round > hw.round) for (const s of r.statuses) continued.set(s.studentId, { id: r.id, dueDate: r.dueDate });
  const roster = students.map((student) => ({
    student,
    status: byStudent.get(student.id)?.status ?? "PENDING",
    note: byStudent.get(student.id)?.note ?? "",
  }));
  return { ...hw, roster, rounds, continued, assignee: assigneeLabel(hw.classroom.name, hw.individual, students) };
}

/** Yeni ödev: sınıfın tüm öğrencileri (ek üyeler dahil) ya da yalnızca `studentIds` için PENDING durum kaydı oluşturur. */
export async function createHomework(ownerId: string, input: unknown, opts: Opts = {}) {
  const { classroomId, studentIds, items, ...data } = parse(HomeworkCreateInput, input);
  await assertKindAllowed(ownerId, data.kind);
  const classroom = await getClassroom(ownerId, classroomId);
  await assertTeaches(ownerId, opts, classroom.id, data.subject, true);
  // Ezber çizelgesi grubun bütün öğrencilerini gösterir; parça tek öğrenciye verilmez
  if (studentIds && data.kind === "MEMORIZATION") throw invalid("Ezber parçası gruba verilir, öğrenci seçilmez.");
  if (items.length && data.kind === "MEMORIZATION") throw invalid("Ezber parçasına yapılacaklar listesi eklenmez.");
  const students = await listStudents(ownerId, { inClass: classroom.id, ...(studentIds ? { ids: studentIds } : {}) });
  if (studentIds && students.length !== studentIds.length) throw invalid("Seçilen öğrencilerden biri bu sınıfta değil. Sayfayı yenileyip yeniden seçin.");
  const hw = await prisma.homework.create({
    data: {
      ownerId,
      classroomId: classroom.id,
      ...(await withSubject(ownerId, data, data.kind)),
      individual: !!studentIds,
      statuses: { create: students.map((s) => ({ studentId: s.id, status: "PENDING" })) },
      items: { create: items.map((text, order) => ({ text, order })) },
    },
  });
  return { id: hw.id, students: students.length };
}

/** Ödevin ders/başlık/açıklama/teslim tarihini günceller. */
export async function updateHomework(ownerId: string, id: string, input: unknown) {
  const b = parse(HomeworkInput, input);
  const hw = await ownHomework(ownerId, id);
  const data = await withSubject(ownerId, b, hw.kind);
  await prisma.homework.update({ where: { id: hw.id }, data });
}

export async function deleteHomework(ownerId: string, id: string) {
  const hw = await ownHomework(ownerId, id);
  await prisma.homework.delete({ where: { id: hw.id } });
}

/** Verilenlerden ödevin öğrencileri: öğrenciye özelse ödevin verildikleri, değilse sınıftakiler (ek üyeler dahil). */
export async function homeworkStudentIds(ownerId: string, hw: { id: string; individual: boolean; classroomId: string }, ids: string[]) {
  const rows = hw.individual
    ? (await prisma.homeworkStatus.findMany({ where: { homeworkId: hw.id, studentId: { in: ids } }, select: { studentId: true } })).map((s) => s.studentId)
    : (await listStudents(ownerId, { ids, inClass: hw.classroomId })).map((s) => s.id);
  return new Set(rows);
}

/**
 * Öğrenci durumlarını günceller (tek ya da toplu). Ödevin sınıfında olmayan (öğrenciye özelse ödevin verilmediği) öğrenciler ve
 * bilinmeyen durumlar sessizce atlanır; not 500 karakterle sınırlanır.
 */
export async function setHomeworkStatuses(ownerId: string, id: string, input: unknown, opts: Opts = {}) {
  const { updates: list } = parse(StatusesInput, input);
  const hw = await ownHomework(ownerId, id);
  await assertTeaches(ownerId, opts, hw.classroomId, hw.subject);
  // Yalnızca ödevin sınıfındaki öğrenciler (ek üyeler dahil); başka sınıfın öğrencisine durum yazılmaz
  const valid = await homeworkStudentIds(ownerId, hw, list.map((u) => u.studentId));

  await prisma.$transaction(
    list
      .filter((u) => valid.has(u.studentId) && (u.status === undefined || u.status in HOMEWORK))
      .map((u) => {
        const data: { status?: string; note?: string } = {};
        if (u.status !== undefined) data.status = u.status;
        if (u.note !== undefined) data.note = u.note;
        return prisma.homeworkStatus.upsert({
          where: { homeworkId_studentId: { homeworkId: hw.id, studentId: u.studentId } },
          update: data,
          create: { homeworkId: hw.id, studentId: u.studentId, status: data.status ?? "PENDING", note: data.note ?? "" },
        });
      }),
  );
}

/** Öğrenci başına (kurumun ödevlerindeki) durum sayıları. `studentIds` verilirse yalnızca onlar. */
export async function homeworkCountsByStudent(ownerId: string, studentIds?: string[]) {
  const rows = await prisma.homeworkStatus.findMany({
    where: { homework: { ownerId }, ...(studentIds ? { studentId: { in: studentIds } } : {}) },
    select: { studentId: true, status: true },
  });
  const map = new Map<string, StatusCounts>();
  for (const r of rows) {
    let c = map.get(r.studentId);
    if (!c) map.set(r.studentId, (c = emptyCounts()));
    tally(c, r.status);
  }
  return map;
}

/** Bir öğrencinin (kurumun ödevlerindeki) durum kayıtları, ödeviyle; teslim tarihine göre yeniden eskiye. */
export async function studentHomework(ownerId: string, studentId: string) {
  return prisma.homeworkStatus.findMany({
    where: { studentId, homework: { ownerId } },
    include: { homework: true },
    orderBy: { homework: { dueDate: "desc" } },
  });
}

/**
 * Bir sınıfın bir dersindeki ödevler (teslimi `date`'ten 14 gün önce ile 21 gün sonrası arasında), durum sayılarıyla.
 * Öğretmenin ders ekranı için.
 */
export async function homeworkForLesson(ownerId: string, classroomId: string, subject: string, date: string) {
  const d = atNoon(date);
  const from = new Date(d.getTime() - 14 * 86400000);
  const to = new Date(d.getTime() + 21 * 86400000);
  const list = await prisma.homework.findMany({
    where: { ownerId, classroomId, subject, dueDate: { gte: from, lte: to } },
    include: { classroom: { select: { name: true } }, statuses: WITH_STUDENTS },
    orderBy: { dueDate: "desc" },
  });
  return currentRounds(list).map((h) => ({
    id: h.id, title: h.title, dueDate: h.dueDate, round: h.round,
    /** Öğrenciye özelse kime verildiği; bütün sınıfa verildiyse null */
    assignee: h.individual ? assigneeLabel(h.classroom.name, true, h.statuses.map((s) => s.student)) : null,
    total: h.statuses.length, pending: h.statuses.filter((s) => s.status === "PENDING").length,
    done: h.statuses.filter((s) => s.status === "DONE").length,
  }));
}

/** Öğretmen ekranı için ödev: kendi dersi değilse null. */
export async function findHomeworkFor(ownerId: string, id: string, opts: Opts = {}) {
  const hw = await findHomework(ownerId, id);
  if (!hw) return null;
  if (opts.teacherId && !(await teachesSubject(ownerId, opts.teacherId, hw.classroomId, hw.subject))) return null;
  return hw;
}

/** Sınıf × ders ödev özeti (teslimi geçmiş ödevler, son `days` gün): ödev sayısı ve durum sayıları. */
export async function homeworkByClassSubject(ownerId: string, days = 60) {
  const now = new Date();
  const from = new Date(now.getTime() - days * 86400000);
  const list = await prisma.homework.findMany({
    where: { ownerId, dueDate: { gte: from, lt: now } },
    include: { classroom: { select: { id: true, name: true } }, statuses: { select: { status: true } } },
  });
  const rows = new Map<string, { classroomId: string; classroom: string; subject: string; count: number; counts: StatusCounts }>();
  for (const h of list) {
    const k = `${h.classroomId}|${h.subject}`;
    const r = rows.get(k) ?? { classroomId: h.classroomId, classroom: h.classroom.name, subject: h.subject, count: 0, counts: emptyCounts() };
    r.count++;
    for (const s of h.statuses) tally(r.counts, s.status);
    rows.set(k, r);
  }
  return [...rows.values()].sort((a, b) => a.classroom.localeCompare(b.classroom, "tr", { numeric: true }) || a.subject.localeCompare(b.subject, "tr"));
}

/** Sınıfın ödev sayısı (arşivleme kararı için: ödevi olan sınıf silinmez). */
export async function homeworkCountForClassroom(ownerId: string, classroomId: string, db: Prisma.TransactionClient = prisma) {
  return db.homework.count({ where: { ownerId, classroomId } });
}

/**
 * Teslim günü (YYYY-MM-DD). Teslim, oluşturulurken sunucu saatine göre günün 23.59'u olarak yazılır
 * (HomeworkInput); gün de aynı saat diliminden okunur ki sunucu UTC'de çalışırken ertesi güne kaymasın.
 */
const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Sunucu saatine göre günün başı: teslimi bu andan önce olan parçanın teslim günü geçmiştir. */
const localMidnight = (day: string) => new Date(`${day}T00:00:00`);

/**
 * Ezber çizelgesi: grubun ezber parçaları (teslim gününe göre) ve öğrenci × parça durumları. Öğrenciler grubun bugünkü
 * öğrencileri ile durum kaydı olanlardır; kaydı olmayan "dinlenmedi" sayılır. `debts`: teslimi geçmiş, verilmemiş parça.
 * `subjects` verilirse yalnızca o derslerin parçaları (öğretmen ekranı).
 */
export async function memorizationSheet(ownerId: string, classroomId: string, today: string, subjects?: string[]) {
  const parts = await prisma.homework.findMany({
    where: { ownerId, classroomId, kind: "MEMORIZATION", ...(subjects ? { subject: { in: subjects } } : {}) },
    orderBy: [{ dueDate: "asc" }, { title: "asc" }],
    select: { id: true, title: true, subject: true, planTopic: true, dueDate: true, statuses: { select: { studentId: true, status: true } } },
  });
  const inClass = await listStudents(ownerId, { inClass: classroomId });
  const ids = [...new Set([...inClass.map((s) => s.id), ...parts.flatMap((p) => p.statuses.map((s) => s.studentId))])];
  const students = ids.length ? await listStudents(ownerId, { ids }, "name") : [];
  const status = new Map(parts.flatMap((p) => p.statuses.map((s) => [`${p.id}/${s.studentId}`, s.status] as const)));
  return {
    parts: parts.map((p) => ({ id: p.id, title: p.title, subject: p.subject, planTopic: p.planTopic, due: dayOf(p.dueDate) })),
    students: students.map((st) => {
      const cells = parts.map((p) => status.get(`${p.id}/${st.id}`) ?? "PENDING");
      const debts = parts.filter((p, i) => isMemorizationDebt(cells[i], dayOf(p.dueDate), today)).length;
      return { id: st.id, name: `${st.firstName} ${st.lastName}`, studentNo: st.studentNo, cells, done: cells.filter((c) => c === "DONE").length, debts };
    }),
  };
}

/**
 * Kurumun ezberi geciken öğrencileri, geciken parçası çok olan önce: Özet ve karne için. Geciken parça: teslim günü bugünden önce olan,
 * "eksik" ya da "veremedi" durumundaki parça.
 */
export async function memorizationDebts(ownerId: string, today: string, studentIds?: string[]) {
  const rows = await prisma.homeworkStatus.findMany({
    where: {
      homework: { ownerId, kind: "MEMORIZATION", dueDate: { lt: localMidnight(today) } },
      status: { in: ["PARTIAL", "NOT_DONE"] },
      ...(studentIds ? { studentId: { in: studentIds } } : {}),
    },
    select: {
      status: true,
      student: { select: { id: true, firstName: true, lastName: true } },
      homework: { select: { id: true, title: true, dueDate: true, classroom: { select: { name: true } } } },
    },
  });
  const byStudent = new Map<string, { id: string; name: string; parts: { id: string; title: string; due: string; status: string; classroom: string }[] }>();
  for (const r of rows) {
    const due = dayOf(r.homework.dueDate);
    if (!isMemorizationDebt(r.status, due, today)) continue;
    const entry = byStudent.get(r.student.id) ?? { id: r.student.id, name: `${r.student.firstName} ${r.student.lastName}`, parts: [] };
    entry.parts.push({ id: r.homework.id, title: r.homework.title, due, status: r.status, classroom: r.homework.classroom.name });
    byStudent.set(r.student.id, entry);
  }
  return [...byStudent.values()]
    .map((s) => ({ ...s, parts: s.parts.sort((a, b) => a.due.localeCompare(b.due)) }))
    .sort((a, b) => b.parts.length - a.parts.length || a.name.localeCompare(b.name, "tr"));
}

/**
 * Teslimi yaklaşan performans görevleri (bugün dahil `days` gün içinde, teslim gününe göre): Özet için. `pending`:
 * henüz teslim etti işaretlenmemiş öğrenci sayısı.
 */
export async function upcomingPerformanceTasks(ownerId: string, today: string, days = 14) {
  const end = new Date(localMidnight(today).getTime());
  end.setDate(end.getDate() + days + 1);
  const rows = await prisma.homework.findMany({
    where: { ownerId, kind: "PERFORMANCE_TASK", dueDate: { gte: localMidnight(today), lt: end } },
    orderBy: [{ dueDate: "asc" }, { title: "asc" }],
    select: { id: true, title: true, subject: true, dueDate: true, individual: true, classroom: { select: { name: true } }, statuses: WITH_STUDENTS },
  });
  return rows.map((h) => {
    const due = dayOf(h.dueDate);
    return {
      id: h.id, title: h.title, subject: h.subject, classroom: assigneeLabel(h.classroom.name, h.individual, h.statuses.map((s) => s.student)), due,
      days: Math.round((Date.parse(due) - Date.parse(today)) / 86400000),
      total: h.statuses.length,
      pending: h.statuses.filter((s) => s.status !== "DONE").length,
    };
  });
}
