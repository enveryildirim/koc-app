/** Kurum özeti (ana sayfa) verisi. */
import { activeAcademicYear } from "@/modules/enrollment/server";
import { prisma } from "@/shared/db";
import { dayOfWeek, ymd } from "@/shared/date";
import { parse, z } from "@/shared/validation";
import { schoolYearLabel } from "@/modules/planning";

const count = (arr: { status: string; _count: number }[], s: string) => arr.find((a) => a.status === s)?._count ?? 0;
const avg = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

/** Kurumun bugünkü ve son 30 günlük özeti. */
export async function institutionDashboard(ownerId: string) {
  const today = ymd();
  const monthAgo = ymd(new Date(Date.now() - 30 * 86400000));
  const dow = dayOfWeek(today);
  const range = await activeAcademicYear(ownerId);
  const classroom = { academicYearId: range?.id ?? null, archivedAt: null };

  const [studentCount, classCount, exams, todaySlots, todaySessions, att, hw, upcoming, absentTop] = await Promise.all([
    prisma.student.count({ where: { ownerId, external: false } }),
    prisma.classroom.count({ where: { ownerId, ...classroom } }),
    prisma.exam.findMany({ where: { ownerId }, orderBy: { date: "desc" }, take: 5, include: { results: { select: { totalNet: true } } } }),
    prisma.scheduleSlot.findMany({ where: { ownerId, dayOfWeek: dow, classroom }, include: { classroom: true, teacher: true }, orderBy: { startTime: "asc" } }),
    prisma.lessonSession.findMany({ where: { ownerId, date: today }, select: { slotId: true } }),
    prisma.attendance.groupBy({ by: ["status"], where: { session: { ownerId, date: { gte: monthAgo } } }, _count: true }),
    prisma.homeworkStatus.groupBy({ by: ["status"], where: { homework: { ownerId, dueDate: { gte: new Date(monthAgo) } } }, _count: true }),
    prisma.homework.findMany({
      where: { ownerId, dueDate: { gte: new Date(today) } },
      orderBy: { dueDate: "asc" },
      take: 5,
      include: { classroom: true },
    }),
    // Son 30 günde en çok devamsızlık yapanlar
    prisma.attendance.groupBy({
      by: ["studentId"],
      where: { status: "ABSENT", session: { ownerId, date: { gte: monthAgo } } },
      _count: true,
      orderBy: { _count: { studentId: "desc" } },
      take: 6,
    }),
  ]);
  const absentStudents = await prisma.student.findMany({ where: { ownerId, id: { in: absentTop.map((a) => a.studentId) } }, include: { classroom: true } });

  const attTotal = att.reduce((s, a) => s + a._count, 0);
  const hwGraded = count(hw, "DONE") + count(hw, "PARTIAL") + count(hw, "NOT_DONE");
  const taken = new Set(todaySessions.map((s) => s.slotId));

  return {
    today,
    dow,
    studentCount,
    classCount,
    /** Son 5 deneme (yeniden eskiye), katılım ve ortalama netle. */
    exams: exams.map(({ results, ...e }) => ({ ...e, participants: results.length, avgNet: avg(results.map((r) => r.totalNet)) })),
    /** Bugünün program dersleri; `taken`: yoklaması alındı mı. */
    todaySlots: todaySlots.map((s) => ({ ...s, taken: taken.has(s.id) })),
    attendance: {
      absent: count(att, "ABSENT"),
      rate: attTotal ? Math.round(((count(att, "PRESENT") + count(att, "LATE")) / attTotal) * 100) : null,
    },
    homework: {
      notDone: count(hw, "NOT_DONE"),
      rate: hwGraded ? Math.round((count(hw, "DONE") / hwGraded) * 100) : null,
    },
    upcomingHomework: upcoming,
    topAbsentees: absentTop.flatMap((a) => {
      const student = absentStudents.find((s) => s.id === a.studentId);
      return student ? [{ student, absent: a._count }] : [];
    }),
  };
}

/**
 * Kurulum adımı. count: tamamlanma ölçüsü (0 ise eksik); summary: tamamlanınca gösterilen sayı ("4 sınıf").
 * skippable: kurum kullanmıyorsa atlanabilir (atlananlar `Setting` > `setup.skipped`).
 */
export type SetupStep = {
  key: SetupKey; label: string; hint: string; count: number; summary: string; href: string; action: string; skippable: boolean; skipped: boolean;
};

export type SetupKey = "egitim-yili" | "siniflar" | "personel" | "ogrenciler" | "dersler" | "program" | "takvim" | "ogretmen-girisi";
/** Atlanabilen adımlar: sınıfsız, öğrencisiz, derssiz kurum olmaz; personel, program, takvim ve öğretmen girişi kuruma göre değişir. */
const SKIPPABLE: SetupKey[] = ["personel", "program", "takvim", "ogretmen-girisi"];
const SKIP_SETTING = "setup.skipped";

async function skippedSteps(ownerId: string): Promise<SetupKey[]> {
  const row = await prisma.setting.findUnique({ where: { ownerId_key: { ownerId, key: SKIP_SETTING } } });
  try {
    const v = row ? JSON.parse(row.value) : [];
    return Array.isArray(v) ? v.filter((k): k is SetupKey => SKIPPABLE.includes(k)) : [];
  } catch {
    return [];
  }
}

/**
 * Kurulum rehberi (Özet sayfası): yeni kurumun sırayla yapacağı tanımlar ve her birinin kayıt sayısı.
 * Önce çalışma yılı etkinleştirilir. Takvim adımı o yılın kurum geneli tatillerini sayar; öğretmen girişi adımı
 * oluşturulmuş kişisel giriş linklerini (özette kaçının kullanıldığı da yazar).
 * Bütün adımlar tamamlandığında ya da kalanlar atlandığında rehber gösterilmez (KROKI.md > Sayfa haritası).
 */
export async function setupSteps(ownerId: string): Promise<SetupStep[]> {
  const year = await activeAcademicYear(ownerId);
  const classroom = { academicYearId: year?.id ?? null, archivedAt: null };
  const [classes, teachers, students, courses, slots, holidays, links, skipped] = await Promise.all([
    prisma.classroom.count({ where: { ownerId, ...classroom } }),
    prisma.teacher.count({ where: { ownerId, archivedAt: null } }),
    prisma.student.count({ where: { ownerId, external: false } }),
    prisma.course.count({ where: { ownerId, archivedAt: null, classroom } }),
    prisma.scheduleSlot.count({ where: { ownerId, classroom } }),
    year ? prisma.calendarEvent.count({ where: {
      ownerId,
      kind: "HOLIDAY",
      classroomId: null,
      startDate: { lte: year.endsOn },
      endDate: { gte: year.startsOn },
    } }) : 0,
    prisma.accessLink.groupBy({ by: ["ownerId"], where: { ownerId }, _count: { _all: true, lastUsedAt: true } }),
    skippedSteps(ownerId),
  ]);
  const linked = links[0]?._count._all ?? 0;
  const loggedIn = links[0]?._count.lastUsedAt ?? 0;
  const step = (key: SetupKey, s: Omit<SetupStep, "key" | "skippable" | "skipped">): SetupStep => ({
    key, ...s, skippable: SKIPPABLE.includes(key), skipped: s.count === 0 && skipped.includes(key),
  });
  return [
    step("egitim-yili", {
      label: "Eğitim yılını açın", hint: "Sınıflar, ders programı ve raporlar etkin eğitim yılına göre çalışır.",
      count: year ? 1 : 0, summary: year ? schoolYearLabel(year.year) : "", href: "/kurum/egitim-yillari", action: "Eğitim yılını ayarla",
    }),
    step("siniflar", {
      label: "Sınıfları ekleyin", hint: "Öğrenciler, dersler ve ders programı sınıflara bağlanır.",
      count: classes, summary: `${classes} sınıf`, href: "/kurum/siniflar?new=1", action: "Sınıf ekle",
    }),
    step("personel", {
      label: "Öğretmenleri ekleyin", hint: "Öğretmenler derslere atanır; etüt mesulleri sınıflarını takip eder.",
      count: teachers, summary: `${teachers} kişi`, href: "/kurum/personel?new=1", action: "Öğretmen ekle",
    }),
    step("ogrenciler", {
      label: "Öğrencileri ekleyin", hint: "Tek tek ekleyebilir ya da Excel listesiyle toplu yükleyebilirsiniz.",
      count: students, summary: `${students} öğrenci`, href: "/kurum/ogrenciler?new=1", action: "Öğrenci ekle",
    }),
    step("dersler", {
      label: "Sınıfların derslerini tanımlayın", hint: "Ödev, yoklama, not ve yıllık plan bu derslere bağlanır.",
      count: courses, summary: `${courses} ders`, href: "/kurum/dersler?new=1", action: "Ders ekle",
    }),
    step("program", {
      label: "Ders programını girin", hint: "Özet'teki bugünün dersleri ve yoklama listesi programdan gelir.",
      count: slots, summary: `${slots} saat`, href: "/kurum/ders-programi", action: "Programı kur",
    }),
    step("takvim", {
      label: "Tatilleri takvime ekleyin", hint: "Yıllık plan haftaları tatillere göre dağıtılır; tatil günü yoklama beklenmez.",
      count: holidays, summary: `${holidays} tatil`, href: year ? `/kurum/takvim?view=year&year=${year.year}` : "/kurum/takvim", action: "Tatilleri ekle",
    }),
    step("ogretmen-girisi", {
      label: "Öğretmenlere giriş linki gönderin", hint: "Her öğretmenin kişisel linki Personel sayfasındadır; öğretmen yoklama ve ödevi kendisi girer.",
      count: linked, summary: `${linked} link, ${loggedIn} öğretmen giriş yaptı`, href: "/kurum/personel", action: "Linkleri gönder",
    }),
  ];
}

const SkipInput = z.object({
  key: z.enum(SKIPPABLE as [SetupKey, ...SetupKey[]], "Bu adım atlanamaz."),
  skipped: z.boolean("Geçersiz değer."),
});

/** Kurulum adımını atlar ya da geri alır. Gövde: { key, skipped }. */
export async function setSetupStepSkipped(ownerId: string, input: unknown) {
  const { key, skipped } = parse(SkipInput, input);
  const current = await skippedSteps(ownerId);
  const next = skipped ? [...new Set([...current, key])] : current.filter((k) => k !== key);
  await prisma.setting.upsert({
    where: { ownerId_key: { ownerId, key: SKIP_SETTING } },
    create: { ownerId, key: SKIP_SETTING, value: JSON.stringify(next) },
    update: { value: JSON.stringify(next) },
  });
  return { skipped: next };
}
