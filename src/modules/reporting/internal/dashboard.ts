/** Kurum özeti (ana sayfa) verisi. */
import { activeAcademicYear } from "@/modules/enrollment/server";
import { prisma } from "@/shared/db";
import { dayOfWeek, ymd } from "@/shared/date";
import { parse, z } from "@/shared/validation";
import { assigneeLabel } from "@/modules/homework";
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
    prisma.exam.findMany({
      // Yalnız sonucu girilmiş ortak denemeler: ileri tarihli, çalışma kâğıdı ve öğrenciye özel deneme "son deneme" değildir
      where: {
        ownerId, purpose: "EXAM", targetStudentId: null,
        OR: [{ results: { some: {} } }, { personalization: { participants: { some: { answers: { not: null } } } } }],
      },
      orderBy: { date: "desc" }, take: 5,
      include: {
        results: { select: { totalNet: true } },
        // Dönem denemesinin sonucu katılımcının cevaplarıdır (ExamResult yok)
        personalization: { select: { _count: { select: { participants: { where: { answers: { not: null } } } } } } },
      },
    }),
    prisma.scheduleSlot.findMany({ where: { ownerId, dayOfWeek: dow, classroom }, include: { classroom: true, teacher: true }, orderBy: { startTime: "asc" } }),
    prisma.lessonSession.findMany({ where: { ownerId, date: today }, select: { slotId: true } }),
    prisma.attendance.groupBy({ by: ["status"], where: { session: { ownerId, date: { gte: monthAgo } } }, _count: true }),
    prisma.homeworkStatus.groupBy({ by: ["status"], where: { homework: { ownerId, dueDate: { gte: new Date(monthAgo) } } }, _count: true }),
    prisma.homework.findMany({
      where: { ownerId, dueDate: { gte: new Date(today) } },
      orderBy: { dueDate: "asc" },
      take: 5,
      include: { classroom: true, statuses: { where: { homework: { individual: true } }, select: { student: { select: { firstName: true, lastName: true } } } } },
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
    /** Sonucu girilmiş son 5 deneme (yeniden eskiye), katılım ve ortalama netle (dönem denemesinde net yoktur). */
    exams: exams.map(({ results, personalization, ...e }) => ({
      ...e,
      participants: personalization ? personalization._count.participants : results.length,
      avgNet: avg(results.map((r) => r.totalNet)),
    })),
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
    upcomingHomework: upcoming.map(({ statuses, ...h }) => ({ ...h, assignee: assigneeLabel(h.classroom.name, h.individual, statuses.map((s) => s.student)) })),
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

export const SETUP_KEYS = [
  "egitim-yili", "siniflar", "personel", "ogrenciler", "dersler", "program", "takvim", "ogretmen-girisi",
  "katalog", "donem-dersleri", "aol-bilgileri", "soru-havuzu", "plan", "puan-cetvelleri",
] as const;
export type SetupKey = (typeof SETUP_KEYS)[number];
/**
 * Atlanabilen adımlar: sınıfsız, öğrencisiz, derssiz kurum olmaz; personel, program, takvim, öğretmen girişi ve
 * puan cetveli kuruma göre değişir.
 */
const SKIPPABLE: SetupKey[] = ["personel", "program", "takvim", "ogretmen-girisi", "puan-cetvelleri"];
/** Bugünkü (türü seçilmemiş birimin) adımları. */
export const DEFAULT_SETUP: SetupKey[] = ["egitim-yili", "siniflar", "personel", "ogrenciler", "dersler", "program", "takvim", "ogretmen-girisi"];
/** Adımın sırası ve, gerekirse, birimin türüne göre başka adı ve açıklaması (sayfa katmanı verir). */
export type SetupSpec = SetupKey | { key: SetupKey; label?: string; hint?: string; action?: string };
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
export async function setupSteps(ownerId: string, specs: SetupSpec[] = DEFAULT_SETUP): Promise<SetupStep[]> {
  const year = await activeAcademicYear(ownerId);
  const classroom = { academicYearId: year?.id ?? null, archivedAt: null };
  const wanted = new Set(specs.map((spec) => (typeof spec === "string" ? spec : spec.key)));
  // Yalnızca listedeki adımların sayısı okunur
  const count = <T,>(key: SetupKey, read: () => Promise<T>, empty: T) => (wanted.has(key) ? read() : Promise.resolve(empty));
  const [classes, teachers, students, courses, slots, holidays, links, subjects, periodCourses, aolLogins, questions, plans, rubrics, skipped] = await Promise.all([
    count("siniflar", () => prisma.classroom.count({ where: { ownerId, ...classroom } }), 0),
    count("personel", () => prisma.teacher.count({ where: { ownerId, archivedAt: null } }), 0),
    count("ogrenciler", () => prisma.student.count({ where: { ownerId, external: false } }), 0),
    count("dersler", () => prisma.course.count({ where: { ownerId, archivedAt: null, classroom } }), 0),
    count("program", () => prisma.scheduleSlot.count({ where: { ownerId, classroom } }), 0),
    count("takvim", async () => year ? prisma.calendarEvent.count({ where: {
      ownerId,
      kind: "HOLIDAY",
      classroomId: null,
      startDate: { lte: year.endsOn },
      endDate: { gte: year.startsOn },
    } }) : 0, 0),
    count("ogretmen-girisi", () => prisma.accessLink.groupBy({ by: ["ownerId"], where: { ownerId }, _count: { _all: true, lastUsedAt: true } }), []),
    count("katalog", () => prisma.subject.count({ where: { ownerId } }), 0),
    count("donem-dersleri", async () => year ? prisma.studentPeriodCourse.count({ where: { academicYearId: year.id } }) : 0, 0),
    count("aol-bilgileri", () => prisma.studentAolLogin.count({ where: { student: { ownerId } } }), 0),
    count("soru-havuzu", () => prisma.questionItem.count({ where: { ownerId, archivedAt: null } }), 0),
    count("plan", async () => year ? prisma.lessonPlan.count({ where: { ownerId, year: year.year } }) : 0, 0),
    count("puan-cetvelleri", () => prisma.rubric.count({ where: { ownerId } }), 0),
    skippedSteps(ownerId),
  ]);
  const linked = links[0]?._count._all ?? 0;
  const loggedIn = links[0]?._count.lastUsedAt ?? 0;
  type Base = Omit<SetupStep, "key" | "skippable" | "skipped">;
  const base: Record<SetupKey, Base> = {
    "egitim-yili": {
      label: "Eğitim yılını açın", hint: "Sınıflar, ders programı ve raporlar etkin eğitim yılına göre çalışır.",
      count: year ? 1 : 0, summary: year ? schoolYearLabel(year.year) : "", href: "/kurum/egitim-yillari", action: "Eğitim yılını ayarla",
    },
    siniflar: {
      label: "Sınıfları ekleyin", hint: "Öğrenciler, dersler ve ders programı sınıflara bağlanır.",
      count: classes, summary: `${classes} sınıf`, href: "/kurum/siniflar?new=1", action: "Sınıf ekle",
    },
    personel: {
      label: "Öğretmenleri ekleyin", hint: "Öğretmenler derslere atanır; etüt mesulleri sınıflarını takip eder.",
      count: teachers, summary: `${teachers} kişi`, href: "/kurum/personel?new=1", action: "Öğretmen ekle",
    },
    ogrenciler: {
      label: "Öğrencileri ekleyin", hint: "Tek tek ekleyebilir ya da Excel listesiyle toplu yükleyebilirsiniz.",
      count: students, summary: `${students} öğrenci`, href: "/kurum/ogrenciler?new=1", action: "Öğrenci ekle",
    },
    dersler: {
      label: "Sınıfların derslerini tanımlayın", hint: "Ödev, yoklama, not ve yıllık plan bu derslere bağlanır.",
      count: courses, summary: `${courses} ders`, href: "/kurum/dersler?new=1", action: "Ders ekle",
    },
    program: {
      label: "Ders programını girin", hint: "Özet'teki bugünün dersleri ve yoklama listesi programdan gelir.",
      count: slots, summary: `${slots} saat`, href: "/kurum/ders-programi", action: "Programı kur",
    },
    takvim: {
      label: "Tatilleri takvime ekleyin", hint: "Yıllık plan haftaları tatillere göre dağıtılır; tatil günü yoklama beklenmez.",
      count: holidays, summary: `${holidays} tatil`, href: year ? `/kurum/takvim?view=year&year=${year.year}` : "/kurum/takvim", action: "Tatilleri ekle",
    },
    "ogretmen-girisi": {
      label: "Öğretmenlere giriş linki gönderin", hint: "Her öğretmenin kişisel linki Personel sayfasındadır; öğretmen yoklama ve ödevi kendisi girer.",
      count: linked, summary: `${linked} link, ${loggedIn} öğretmen giriş yaptı`, href: "/kurum/personel", action: "Linkleri gönder",
    },
    katalog: {
      label: "Ders kataloğunu kurun", hint: "Dersler kodlarıyla bir kez tanımlanır; dönemlik ders aktarımı ve sorular kataloğa bağlanır.",
      count: subjects, summary: `${subjects} ders`, href: "/kurum/dersler?view=catalog", action: "Kataloğu aç",
    },
    "donem-dersleri": {
      label: "Dönemlik dersleri aktarın", hint: "Her öğrencinin bu dönem aldığı dersler Excel listesiyle yüklenir; kişisel deneme bunlardan hazırlanır.",
      count: periodCourses, summary: `${periodCourses} ders kaydı`, href: "/kurum/ogrenciler/donem-dersleri", action: "Dersleri aktar",
    },
    "aol-bilgileri": {
      label: "Öğrencilerin AÖL bilgilerini girin", hint: "AÖL okul numarası ve şifre şifreli saklanır; dersler ve puanlar bu bilgilerle çekilir.",
      count: aolLogins, summary: `${aolLogins} öğrenci`, href: "/kurum/ogrenciler/aol-aktarimi", action: "Bilgileri gir",
    },
    "soru-havuzu": {
      label: "Soru setlerini hazırlayın", hint: "Denemeler soru havuzundaki derslerin sorularından hazırlanır.",
      count: questions, summary: `${questions} soru`, href: "/kurum/soru-havuzu", action: "Soru havuzunu aç",
    },
    plan: {
      label: "Yıllık ya da haftalık planı girin", hint: "İşlenen konu ve geride kalan ders plana göre izlenir.",
      count: plans, summary: `${plans} plan`, href: "/kurum/takvim/plan", action: "Planları aç",
    },
    "puan-cetvelleri": {
      label: "Puan cetvellerini tanımlayın", hint: "Sözlü ve yazılı değerlendirmeler cetvelin ölçütleriyle puanlanır.",
      count: rubrics, summary: `${rubrics} cetvel`, href: "/kurum/puan-cetvelleri", action: "Cetvel ekle",
    },
  };
  return specs.map((spec) => {
    const { key, ...override } = typeof spec === "string" ? { key: spec } : spec;
    const step = { ...base[key], ...Object.fromEntries(Object.entries(override).filter(([, v]) => v)) };
    return { key, ...step, skippable: SKIPPABLE.includes(key), skipped: step.count === 0 && skipped.includes(key) };
  });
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
