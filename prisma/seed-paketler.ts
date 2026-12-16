/**
 * Örnek Kurum'un tür paketleri için örnek veri (kurum türleri Aşama 4a–4d):
 * - Her birime aktif eğitim yılı, dönemler (devreler) ve öğrenci yerleşimleri.
 * - Örnek Lise (Örgün lise, 4c): okul notları, okul devamsızlığı, kalma riski, performans görevleri, okul yazılı takvimi.
 * - Örnek Dahili (Dahili ders, 4b): ezber çizelgesi, devre karnesi görüşleri, seviye geçiş kararları, tahriri sonuç aktarımı.
 * - Örnek Ortaokul (Ortaokul, 4d): sınıflar, program, yoklama, LGS denemeleri, bugün gelmeyenler ve veli bildirimi,
 *   notu düşen öğrenciler, haftada iki veli raporu.
 * - Örnek Açık Lise (Açık lise, 4a): dönem dersleri, kişisel kitapçıklı dönem denemesi, hazırlık matrisi, resmî sınav takvimi,
 *   geçen yılın resmî sonuçları ve kredi.
 * Kayıtlar mümkün olduğunca modüllerin kendi fonksiyonlarıyla yazılır (ekranların beklediği biçim). Bütün adlar kurgusaldır.
 */
import { PrismaClient } from "@prisma/client";
import { issueSecretToken } from "@/shared/secret-token";
import writeExcel from "write-excel-file/node";
import { importWrittenResults } from "@/modules/assessment/server";
import { createSubject, listSubjects } from "@/modules/catalog/server";
import { saveLevelDecisions, schoolGradeSheet } from "@/modules/enrollment/server";
import { createPeriodExam, previewPeriodExam } from "@/modules/exams/server";
import { createHomework, setHomeworkStatuses } from "@/modules/homework/server";
import { createEvent } from "@/modules/planning/server";
import { createWrittenItems } from "@/modules/question-bank/server";
import { absenceNoticeMessage, periodStartOf } from "@/modules/reporting";
import { promotionList, saveTermReportNote } from "@/modules/reporting/server";
import { EXAM_TYPES, gradeExam, LETTERS, makeBooklet, resolveScoring } from "../src/modules/exams/domain";
import { schoolYearOf } from "../src/modules/planning/calendar";
import { addDays } from "../src/shared/date";
import {
  clearUnit, daysAgo, fillAttendance, FIRST, LAST, phone, pick, seedAssessments, seedCalendar, seedHomework, seedPlan, ymd,
  type SeedClass,
} from "./seed-kurum";
import { SAMPLE_CURRICULUM } from "./sample-curriculum";

/** Bağlantı anahtarları uygulamadaki gibi özet + şifreli kopya olarak yazılır (shared/secret-token). */
const linkToken = () => { const t = issueSecretToken(); return { tokenHash: t.hash, tokenSealed: t.sealed }; };
const parentToken = () => { const t = issueSecretToken(); return { parentTokenHash: t.hash, parentTokenSealed: t.sealed }; };

const today = () => ymd(daysAgo(0));
const ahead = (n: number) => addDays(today(), n);
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (v: number, min = 0, max = 100) => Math.min(max, Math.max(min, v));
const half = (v: number) => Math.round(v * 2) / 2;

/* ================================ Eğitim yılı ================================ */

export type YearContext = { id: string; year: number; startsOn: string; terms: { id: string; name: string }[] };

/**
 * Aktif eğitim yılı, dönemleri ve yerleşimler. Birimin bütün sınıfları bu yıla bağlanır; öğrencinin ana sınıfı ve ek
 * grupları yılın başından geçerli sayılır (geçmiş haftaların yoklaması ve sınav şubesi bu kayıtlardan okunur).
 */
export async function prepareYear(prisma: PrismaClient, ownerId: string, termNames: [string, string]): Promise<YearContext> {
  const year = schoolYearOf(today());
  const startsOn = `${year}-09-07`;
  const endsOn = `${year + 1}-06-25`;
  const y = await prisma.academicYear.create({ data: { ownerId, year, startsOn, endsOn, active: true } });
  await prisma.classroom.updateMany({ where: { ownerId, academicYearId: null }, data: { academicYearId: y.id } });
  const students = await prisma.student.findMany({ where: { ownerId, classroomId: { not: null } }, select: { id: true, classroomId: true } });
  const members = await prisma.classMember.findMany({ where: { ownerId }, select: { studentId: true, classroomId: true } });
  await prisma.studentPlacement.createMany({
    data: [
      ...students.map((s) => ({ studentId: s.id, classroomId: s.classroomId!, kind: "MAIN", startsOn })),
      ...members.map((m) => ({ studentId: m.studentId, classroomId: m.classroomId, kind: "EXTRA", startsOn })),
    ],
  });
  const defs = [
    { name: termNames[0], startsOn, endsOn: `${year + 1}-01-22` },
    { name: termNames[1], startsOn: `${year + 1}-02-08`, endsOn },
  ];
  const terms = [];
  for (const t of defs) terms.push(await prisma.academicTerm.create({ data: { academicYearId: y.id, ...t } }));
  return { id: y.id, year, startsOn, terms: terms.map(({ id, name }) => ({ id, name })) };
}

/* ============================ Ortak küçük yardımcılar ============================ */

/** Benzersiz ad soyadlı öğrenciler (aynı birimde aynı ad tekrar etmez). */
function people(count: number, used: Set<string>) {
  return Array.from({ length: count }, () => {
    let fn: string, ln: string;
    do {
      fn = pick(FIRST);
      ln = pick(LAST);
    } while (used.has(fn + ln));
    used.add(fn + ln);
    return { firstName: fn, lastName: ln, phone: phone(), parentName: `${pick(FIRST)} ${ln}`, parentPhone: phone() };
  });
}

/** Okul notları ve devamsızlığı: 1. dönemin yazılı ve performans notları; bazı öğrencilerde not düşüşü ve kalma riski. */
async function seedSchoolRecords(
  prisma: PrismaClient,
  ownerId: string,
  termId: string,
  opts: { secondExams: number; drops: number; weak: number },
) {
  const classes = await prisma.classroom.findMany({
    where: { ownerId, courses: { some: { kind: "SCHOOL" } } },
    include: { students: { select: { id: true }, orderBy: { studentNo: "asc" } } },
    orderBy: { name: "asc" },
  });
  for (const c of classes) {
    const { subjects } = await schoolGradeSheet(ownerId, c.id, termId);
    if (!subjects.length) continue;
    const weak = new Set(c.students.slice(-opts.weak).map((s) => s.id));
    const dropping = new Set(c.students.slice(1, 1 + opts.drops).map((s) => s.id));
    const rows = [];
    for (const st of c.students) {
      const base = weak.has(st.id) ? rand(28, 42) : rand(52, 92);
      const dropIn = subjects[Math.floor(Math.random() * Math.min(opts.secondExams, subjects.length))]?.id;
      for (const [i, sub] of subjects.entries()) {
        const exam1 = Math.round(clamp(base + rand(-10, 10)));
        const second = i < opts.secondExams;
        const drop = dropping.has(st.id) && sub.id === dropIn;
        const exam2 = second ? Math.round(drop ? clamp(exam1 - rand(18, 30)) : clamp(exam1 + rand(-8, 9))) : null;
        rows.push({
          termId, studentId: st.id, subjectId: sub.id, exam1, exam2,
          perf1: Math.round(clamp(base + rand(0, 18))), perf2: null,
        });
      }
    }
    await prisma.schoolGrade.createMany({ data: rows });
    // Devamsızlık (gün): çoğu öğrencide az; birkaç öğrenci özürsüz sınıra (10) yakın, biri aşmış
    await prisma.schoolAbsence.createMany({
      data: c.students.map((st, i) => {
        const near = i === 3 || weak.has(st.id);
        const over = i === 5;
        return {
          termId, studentId: st.id,
          excused: half(rand(0, 3)),
          unexcused: over ? 11 : near ? half(rand(8, 9.5)) : half(rand(0, 4)),
        };
      }),
    });
  }
}

/** Okulun verdiği performans görevleri ve yazılı takvimi (Özet'te kalan günle görünür). */
async function seedSchoolCalendar(
  ownerId: string,
  tasks: { classroomId: string; subject: string; title: string; due: number; doneShare: number; students: { id: string }[] }[],
  exams: { classroomId: string; title: string; days: number }[],
) {
  for (const t of tasks) {
    const hw = await createHomework(ownerId, {
      kind: "PERFORMANCE_TASK", classroomId: t.classroomId, subject: t.subject, title: t.title, dueDate: ahead(t.due),
      description: "Okulun verdiği performans görevi. Teslim edenler işaretlenir.",
    });
    const updates = t.students.filter(() => Math.random() < t.doneShare).map((s) => ({ studentId: s.id, status: "DONE" }));
    if (updates.length) await setHomeworkStatuses(ownerId, hw.id, { updates });
  }
  for (const e of exams) await createEvent(ownerId, { kind: "SCHOOL_EXAM", title: e.title, startDate: ahead(e.days), classroomId: e.classroomId, parentVisible: true });
}

/* ============================== Örnek Lise (4c) ============================== */

export async function seedLisePaket(prisma: PrismaClient, ownerId: string, year: YearContext) {
  await seedSchoolRecords(prisma, ownerId, year.terms[0].id, { secondExams: 2, drops: 2, weak: 1 });
  const cls = async (name: string) => prisma.classroom.findFirstOrThrow({ where: { ownerId, name }, include: { students: { select: { id: true } } } });
  const [a9, b9, a10, a11] = await Promise.all(["9-A", "9-B", "10-A", "11-A"].map(cls));
  await seedSchoolCalendar(
    ownerId,
    [
      { classroomId: a9.id, subject: "Biyoloji", title: "Hücre modeli projesi", due: 4, doneShare: 0.35, students: a9.students },
      { classroomId: b9.id, subject: "Coğrafya", title: "Yerel iklim gözlem raporu", due: 9, doneShare: 0.2, students: b9.students },
      { classroomId: a10.id, subject: "Fizik", title: "Basit makine deney raporu", due: 6, doneShare: 0.5, students: a10.students },
      { classroomId: a11.id, subject: "Biyoloji", title: "Ekosistem sunumu", due: 12, doneShare: 0.1, students: a11.students },
    ],
    [
      { classroomId: a9.id, title: "Fizik 2. yazılı", days: 2 },
      { classroomId: b9.id, title: "Coğrafya 2. yazılı", days: 5 },
      { classroomId: a10.id, title: "Biyoloji 2. yazılı", days: 8 },
      { classroomId: a11.id, title: "Türk Dili ve Edebiyatı 2. yazılı", days: 13 },
    ],
  );
}

/* ============================= Örnek Dahili (4b) ============================= */

const MEMORIZATION: Record<string, string[]> = {
  "SEVİYE-1": ["Fâtiha ve Fil–Nâs sûreleri", "Âyetü'l-Kürsî", "Âmenerrasûlü", "Kunût duaları", "Duhâ–İnşirah sûreleri", "Mülk 1–10"],
  "SEVİYE-2": ["Mülk 1–10", "Mülk 11–20", "Mülk 21–30", "Nebe 1–20", "Nebe 21–40", "Rahmân 1–25"],
};
const COMMENTS = [
  "Derslere düzenli katılıyor, ezberlerini zamanında veriyor. Tecvid kurallarını okumaya iyi yansıtıyor.",
  "Okuması akıcılaştı; ezberde tekrar eksikliği var, hafta içi tekrar programı öneriyoruz.",
  "Gayretli ve yardımsever. Şifâhî imtihanda başarılı oldu.",
  "Devamına dikkat etmeli; kaçırdığı ezber parçalarını telafi etmesi gerekiyor.",
  "Sınıf içinde örnek tavırlı, okuması güzel. Bir üst seviyeye hazır.",
  "Ezber borcu birikti; veliyle görüşülerek takip planı yapıldı.",
];

export async function seedDahiliPaket(prisma: PrismaClient, ownerId: string, year: YearContext) {
  const groups = await prisma.classroom.findMany({ where: { ownerId }, include: { students: { select: { id: true }, orderBy: { studentNo: "asc" } } }, orderBy: { name: "asc" } });
  // Ezber: geçmiş haftaların parçaları teslim edilmiş ya da borç; son parça önümüzdeki hafta
  const lagging = new Set(groups.flatMap((g) => g.students.filter((_, i) => i % 9 === 4).map((s) => s.id)));
  for (const g of groups) {
    const parts = MEMORIZATION[g.name] ?? [];
    for (const [i, title] of parts.entries()) {
      const due = ahead(-35 + i * 7 + (i === parts.length - 1 ? 7 : 0));
      const hw = await createHomework(ownerId, { kind: "MEMORIZATION", classroomId: g.id, subject: "Kur'ân-ı Kerîm", title, dueDate: due });
      const past = due < today();
      const updates = g.students.flatMap((s) => {
        const r = Math.random();
        if (!past) return r < 0.2 ? [{ studentId: s.id, status: "DONE" }] : [];
        const missP = lagging.has(s.id) ? 0.55 : 0.03;
        const status = r < missP ? "NOT_DONE" : r < missP + 0.05 ? "PARTIAL" : "DONE";
        return [{ studentId: s.id, status }];
      });
      if (updates.length) await setHomeworkStatuses(ownerId, hw.id, { updates });
    }
  }
  // Devre karnesi: SEVİYE-2'nin bir kısmına tavır ve görüş yazılmış
  const term = year.terms[0];
  const conduct = ["VERY_GOOD", "GOOD", "VERY_GOOD", "FAIR", "VERY_GOOD", "POOR"];
  for (const g of groups) {
    for (const [i, s] of g.students.slice(0, 6).entries()) {
      await saveTermReportNote(ownerId, { termId: term.id, studentId: s.id, conduct: conduct[i], comment: COMMENTS[i] });
    }
  }
  // Seviye geçişi: SEVİYE-2'de ilk beş öğrencinin kararı verilmiş, diğerleri öneriyle bekliyor
  const upper = groups.find((g) => g.name === "SEVİYE-2");
  if (upper) {
    const list = await promotionList(ownerId, upper.id, today());
    const decided = (list?.students ?? []).slice(0, 5).map((s) => ({ studentId: s.id, decision: s.suggestion, suggested: s.suggestion }));
    if (decided.length) await saveLevelDecisions(ownerId, year.id, { decisions: decided });
    // Tahriri sonuç aktarımı: Türkiye geneli yazılının Excel'i (200 puan üzerinden; bir öğrenci gelmedi)
    const course = await prisma.course.findFirst({ where: { classroomId: upper.id, name: "İlmihal" } });
    const students = await prisma.student.findMany({ where: { classroomId: upper.id }, orderBy: { studentNo: "asc" } });
    if (course) {
      const sheet = [
        ["Öğrenci No", "Ad Soyad", "Puan"],
        ...students.map((s, i) => [s.studentNo, `${s.firstName} ${s.lastName}`, i === 3 ? "G" : Math.round(rand(95, 195))]),
      ].map((row) => row.map((value) => ({ value })));
      const buffer = await writeExcel(sheet, { sheet: "Yazılı Sonuçlar", buffer: true });
      const upload = (approval?: string) => {
        const form = new FormData();
        form.set("file", new File([new Uint8Array(buffer)], "tahriri-sonuclar.xlsx"));
        form.set("options", JSON.stringify({ courseId: course.id, date: ymd(daysAgo(9)), title: "Türkiye geneli tahriri imtihan", maxScore: 200, approval }));
        return form;
      };
      const preview = await importWrittenResults(ownerId, upload());
      if (preview.approval) await importWrittenResults(ownerId, upload(preview.approval));
    }
  }
}

/* ============================ Örnek Ortaokul (4d) ============================ */

const LGS_TOPICS: Record<string, string[]> = {
  "Türkçe": ["Sözcükte anlam", "Cümlede anlam", "Paragraf", "Yazım ve noktalama", "Fiilimsiler"],
  "Matematik": ["Çarpanlar ve katlar", "Üslü ifadeler", "Kareköklü ifadeler", "Veri analizi", "Olasılık"],
  "Fen Bilimleri": ["Mevsimler ve iklim", "DNA ve genetik kod", "Basınç", "Madde ve endüstri"],
  "T.C. İnkılap Tarihi": ["Bir kahraman doğuyor", "Milli uyanış", "Ya istiklal ya ölüm"],
  "Din Kültürü": ["Kader inancı", "Zekât ve sadaka", "Din ve hayat"],
  "İngilizce": ["Friendship", "Teen life", "In the kitchen"],
};

/** LGS denemeleri: öğrencinin bölüm başına tutarlı bir başarısı vardır; denemeler ilerledikçe hafif gelişir. */
async function seedLgsExams(prisma: PrismaClient, ownerId: string, takers: { id: string }[], defs: { name: string; ago: number }[]) {
  const t = EXAM_TYPES.LGS;
  const skill = new Map<string, number>();
  const sk = (id: string, section: string) => {
    const k = id + section;
    if (!skill.has(k)) skill.set(k, rand(0.3, 0.9));
    return skill.get(k)!;
  };
  for (const [ei, e] of defs.entries()) {
    const sections = t.sections.map((s, si) => {
      const keyA = Array.from({ length: s.count }, () => LETTERS[Math.floor(Math.random() * t.choices)]).join("");
      const { key: keyB, order: bOrder } = makeBooklet(keyA, 11 + ei * 7 + si);
      const list = LGS_TOPICS[s.name] ?? ["Genel"];
      const topics = Array.from({ length: s.count }, (_, i) => list[Math.floor((i * list.length) / s.count)]);
      return { name: s.name, count: s.count, keyA, keyB, bOrder, topics };
    });
    const scoring = resolveScoring("LGS", sections);
    const exam = await prisma.exam.create({ data: { ownerId, name: e.name, type: "LGS", date: daysAgo(e.ago), sections: JSON.stringify(sections), wrongPer: t.wrongPer } });
    const rows = [];
    for (const st of takers) {
      if (Math.random() < 0.05) continue;
      const booklet = Math.random() < 0.5 ? "A" : "B";
      let answers = "";
      for (const s of sections) {
        const key = booklet === "B" ? s.keyB : s.keyA;
        const p = Math.min(0.97, sk(st.id, s.name) + ei * 0.04);
        for (let i = 0; i < s.count; i++) {
          if (Math.random() < 0.1 * (1 - p)) answers += " ";
          else if (Math.random() < p) answers += key[i];
          else answers += LETTERS[Math.floor(Math.random() * t.choices)];
        }
      }
      const g = gradeExam(sections, answers, booklet, t.wrongPer, scoring);
      rows.push({ examId: exam.id, studentId: st.id, booklet, answers, stats: JSON.stringify(g.stats), totalNet: g.totalNet, score: g.score, source: "OMR" });
    }
    await prisma.examResult.createMany({ data: rows });
  }
}

/** Ortaokul birimi: sınıflar, öğretmenler, okul dersleri, hafta içi program, yoklama, LGS denemeleri, ödev, plan, veli raporu. */
export async function seedOrtaokul(prisma: PrismaClient, ownerId: string): Promise<SeedClass[]> {
  await clearUnit(prisma, ownerId);
  const teacherDefs: [string, string, string?][] = [
    ["Sinan Arı", "Türkçe"], ["Kadir Ekin", "Matematik"], ["Nuri Çağlar", "Fen Bilimleri"], ["Ufuk Tan", "Sosyal Bilgiler"],
    ["Metin Ova", "İngilizce"], ["Barış Uzun", "Etüt", "MENTOR"],
  ];
  const teachers: Record<string, string> = {};
  for (const [name, branch, role] of teacherDefs) {
    const t = await prisma.teacher.create({ data: { ownerId, name, branch, role: role ?? "TEACHER" } });
    teachers[branch] = t.id;
    await prisma.accessLink.create({ data: { ownerId, teacherId: t.id, name, role: role ?? "TEACHER", ...linkToken() } });
  }
  const classDefs = [
    { name: "5-A", level: "5", size: 14 }, { name: "6-A", level: "6", size: 15 }, { name: "7-A", level: "7", size: 16 },
    { name: "8-A", level: "8", size: 17 }, { name: "8-B", level: "8", size: 16 },
  ];
  const used = new Set<string>();
  let no = 3001;
  const classes: (SeedClass & { level: string })[] = [];
  for (const def of classDefs) {
    const cls = await prisma.classroom.create({ data: { ownerId, name: def.name, level: def.level, mentorId: teachers["Etüt"] } });
    await prisma.student.createMany({ data: people(def.size, used).map((p) => ({ ownerId, classroomId: cls.id, studentNo: String(no++), ...p })) });
    classes.push({ id: cls.id, name: def.name, level: def.level, students: await prisma.student.findMany({ where: { classroomId: cls.id }, orderBy: { studentNo: "asc" } }) });
  }

  // Okul dersleri (öğrencinin okulda aldığı; birimde takviye dersi olarak işlenir) ve hafta içi program
  const subjectsFor = (level: string): [string, string][] => [
    ["Türkçe", "Türkçe"], ["Matematik", "Matematik"], ["Fen Bilimleri", "Fen Bilimleri"],
    [level === "8" ? "T.C. İnkılap Tarihi" : "Sosyal Bilgiler", "Sosyal Bilgiler"], ["İngilizce", "İngilizce"],
  ];
  const TIMES = [["15:00", "15:40"], ["15:50", "16:30"]];
  for (const [ci, c] of classes.entries()) {
    const lessons = subjectsFor(c.level);
    const courseIds: Record<string, string> = {};
    for (const [name, branch] of lessons) {
      const course = await prisma.course.create({ data: { ownerId, classroomId: c.id, name, kind: "SCHOOL", teacherId: teachers[branch] } });
      courseIds[name] = course.id;
    }
    const etut = await prisma.course.create({ data: { ownerId, classroomId: c.id, name: "Etüt", kind: "STUDY", teacherId: teachers["Etüt"] } });
    const slots = [];
    for (let day = 1; day <= 5; day++) {
      for (const [ti, [startTime, endTime]] of TIMES.entries()) {
        // Aynı saatte sınıflar farklı derste: öğretmen çakışmaz
        const [subject, branch] = lessons[(day * 2 + ti + ci) % lessons.length];
        slots.push({ ownerId, classroomId: c.id, teacherId: teachers[branch], courseId: courseIds[subject], subject, lessonType: "GRUP", dayOfWeek: day, startTime, endTime });
      }
    }
    slots.push({ ownerId, classroomId: c.id, teacherId: teachers["Etüt"], courseId: etut.id, subject: "Etüt", lessonType: "ETUT", dayOfWeek: 6, startTime: ["09:30", "10:30", "11:30", "13:30", "14:30"][ci], endTime: ["10:20", "11:20", "12:20", "14:20", "15:20"][ci] });
    await prisma.scheduleSlot.createMany({ data: slots });
  }

  // Yoklama: son 7 hafta ve bugün. Bugün üç öğrenci gelmedi (biri iki dersin ikisine de); birinin velisine bildirildi.
  const absentProne = new Set(classes.flatMap((c) => c.students.filter((_, i) => i === 6).map((s) => s.id)));
  const byClass = new Map(classes.map((c) => [c.id, c.students]));
  await fillAttendance(prisma, ownerId, byClass, { absentP: (id) => (absentProne.has(id) ? 0.22 : 0.04) });
  const todayAbsent = new Set([classes[2].students[4].id, classes[3].students[2].id, classes[4].students[7].id]);
  const day = daysAgo(0);
  const dow = ((day.getDay() + 6) % 7) + 1;
  const todaySlots = await prisma.scheduleSlot.findMany({ where: { ownerId, dayOfWeek: dow } });
  for (const slot of todaySlots) {
    const session = await prisma.lessonSession.create({
      data: { ownerId, slotId: slot.id, classroomId: slot.classroomId, teacherId: slot.teacherId, subject: slot.subject, lessonType: slot.lessonType, date: today(), startTime: slot.startTime, endTime: slot.endTime },
    });
    await prisma.attendance.createMany({
      data: byClass.get(slot.classroomId)!.map((st, i) => ({
        sessionId: session.id, studentId: st.id,
        status: todayAbsent.has(st.id) && !(st.id === classes[4].students[7].id && slot.startTime === TIMES[0][0]) ? "ABSENT" : i === 9 ? "LATE" : "PRESENT",
      })),
    });
  }
  // Geçmiş günlerin bildirimleri: son 5 gündeki gelmeyenlerin çoğunun velisine bildirilmiş
  const institution = (await prisma.institution.findUniqueOrThrow({ where: { id: ownerId } })).name;
  const notify = async (date: string, studentId: string, channel: string) => {
    const st = await prisma.student.findUniqueOrThrow({ where: { id: studentId } });
    const lessons = await prisma.attendance.findMany({ where: { studentId, status: "ABSENT", session: { date } }, include: { session: true } });
    if (!lessons.length) return;
    const message = absenceNoticeMessage({
      parentName: st.parentName, studentName: st.firstName, date, today: date, institution,
      lessons: lessons.map((a) => ({ startTime: a.session.startTime, subject: a.session.subject })),
    });
    await prisma.absenceNotice.create({ data: { ownerId, studentId, date, channel, message, sentAt: new Date(`${date}T${lessons[lessons.length - 1].session.endTime}:00`) } });
  };
  for (let ago = 1; ago <= 5; ago++) {
    const date = ymd(daysAgo(ago));
    const absent = await prisma.attendance.findMany({ where: { status: "ABSENT", session: { ownerId, date } }, select: { studentId: true }, distinct: ["studentId"] });
    for (const a of absent) if (Math.random() < 0.8) await notify(date, a.studentId, pick(["WHATSAPP", "WHATSAPP", "COPY", "MANUAL"]));
  }
  if (todaySlots.length) await notify(today(), classes[3].students[2].id, "WHATSAPP");

  // LGS denemeleri (8. sınıflar)
  await seedLgsExams(prisma, ownerId, classes.filter((c) => c.level === "8").flatMap((c) => c.students), [
    { name: "LGS Deneme 1", ago: 38 }, { name: "LGS Deneme 2", ago: 24 }, { name: "LGS Deneme 3", ago: 9 },
  ]);

  // Ödevler, takvim, yıllık plan, müfredat, sözlü / yazılı
  await seedHomework(prisma, ownerId, classes, [
    { cls: "5-A", subject: "Matematik", title: "Doğal sayılar – 30 soru", dueAgo: 4, markShare: 1 },
    { cls: "6-A", subject: "Türkçe", title: "Okuma günlüğü: 2. hafta", dueAgo: 2, markShare: 0.8 },
    { cls: "7-A", subject: "Fen Bilimleri", title: "Kuvvet ve enerji özet çıkarma", dueAgo: 6, markShare: 1 },
    { cls: "8-A", subject: "Matematik", title: "Kareköklü ifadeler – 40 soru", dueAgo: 3, markShare: 1 },
    { cls: "8-B", subject: "Türkçe", title: "Paragraf testi 4-6", dueAgo: 1, markShare: 0.7 },
    { cls: "8-A", subject: "İngilizce", title: "Unit 5 kelime çalışması", dueAgo: -3, markShare: 0 },
  ]);
  const dayAhead = (n: number) => ymd(daysAgo(-n));
  const cal = await seedCalendar(prisma, ownerId, [
    { kind: "MEETING", title: "8. sınıf veli toplantısı", startDate: dayAhead(6), endDate: dayAhead(6), note: "18:00, toplantı salonu", parentVisible: true },
    { kind: "EXAM", title: "LGS kurum denemesi 4", startDate: dayAhead(11), endDate: dayAhead(11), classroomId: classes[3].id, parentVisible: true },
    { kind: "EXAM", title: "LGS kurum denemesi 4", startDate: dayAhead(11), endDate: dayAhead(11), classroomId: classes[4].id, parentVisible: true },
  ]);
  const MATH8 = "Çarpanlar ve Katlar | 3\nÜslü İfadeler | 3\nKareköklü İfadeler | 4\nVeri Analizi | 2\nBasit Olayların Olma Olasılığı | 2\nCebirsel İfadeler ve Özdeşlikler | 3\nDoğrusal Denklemler | 3\nEşitsizlikler | 2\nÜçgenler | 3\nEşlik ve Benzerlik | 2\nDönüşüm Geometrisi | 2\nGeometrik Cisimler | 3\nGenel tekrar ve LGS denemeleri | 4";
  await seedPlan(prisma, ownerId, cal, { classroomId: classes[3].id, subject: "Matematik", behind: 0, source: MATH8 });
  await seedPlan(prisma, ownerId, cal, { classroomId: classes[4].id, subject: "Matematik", behind: 2, source: MATH8 });
  await seedPlan(prisma, ownerId, cal, {
    classroomId: classes[2].id, subject: "Fen Bilimleri", behind: 1,
    source: "Güneş Sistemi ve Ötesi | 3\nHücre ve Bölünmeler | 3\nKuvvet ve Enerji | 4\nSaf Madde ve Karışımlar | 4\nIşığın Madde ile Etkileşimi | 3\nCanlılarda Üreme, Büyüme ve Gelişme | 4\nElektrik Devreleri | 3",
  });
  const orderInSet = new Map<string, number>();
  await prisma.curriculumTopic.createMany({
    data: SAMPLE_CURRICULUM.filter((r) => r.grade === "8").map((r) => {
      const k = r.subject + "|" + r.grade;
      const order = orderInSet.get(k) ?? 0;
      orderInSet.set(k, order + 1);
      return { ...r, ownerId, order };
    }),
  });
  await seedAssessments(prisma, ownerId, classes, [
    { cls: "7-A", course: "Matematik", rubric: "Yazılı (100 puan)", type: "WRITTEN", days: [20, 6], share: 1, title: "Matematik tarama sınavı" },
    { cls: "6-A", course: "Türkçe", rubric: "Bilgi sözlüsü", type: "ORAL", days: [12], share: 0.6 },
  ]);

  // Veli raporu: haftada iki (ortaokul varsayılanı). Bir önceki aralığın raporu 8-A'nın ilk sekiz velisine gitmiş.
  const current = periodStartOf(today(), "HALF_WEEK");
  const previous = periodStartOf(addDays(current, -1), "HALF_WEEK");
  await prisma.parentDispatch.createMany({
    data: classes[3].students.slice(0, 8).map((st, i) => ({
      ownerId, studentId: st.id, weekStart: previous, channel: i % 4 === 3 ? "COPY" : "WHATSAPP",
      sentAt: new Date(`${current}T09:${String(5 + i * 4).padStart(2, "0")}:00`),
    })),
  });
  for (const [i, st] of classes[3].students.slice(0, 6).entries()) {
    const shared = new Date(Date.now() - (5 + i) * 3600000);
    await prisma.student.update({
      where: { id: st.id },
      data: { ...parentToken(), parentSharedAt: shared, parentViewedAt: i % 2 ? new Date(shared.getTime() + 30 * 60000) : null },
    });
  }
  return classes;
}

export async function seedOrtaokulPaket(prisma: PrismaClient, ownerId: string, year: YearContext) {
  await seedSchoolRecords(prisma, ownerId, year.terms[0].id, { secondExams: 3, drops: 2, weak: 1 });
  const cls = async (name: string) => prisma.classroom.findFirstOrThrow({ where: { ownerId, name }, include: { students: { select: { id: true } } } });
  const [c6, c7, c8a, c8b] = await Promise.all(["6-A", "7-A", "8-A", "8-B"].map(cls));
  await seedSchoolCalendar(
    ownerId,
    [
      { classroomId: c7.id, subject: "Fen Bilimleri", title: "Güneş Sistemi maketi", due: 5, doneShare: 0.3, students: c7.students },
      { classroomId: c6.id, subject: "Türkçe", title: "Kitap tanıtım sunumu", due: 10, doneShare: 0.15, students: c6.students },
    ],
    [
      { classroomId: c8a.id, title: "Matematik 2. yazılı", days: 3 },
      { classroomId: c8b.id, title: "Fen Bilimleri 2. yazılı", days: 7 },
      { classroomId: c7.id, title: "Türkçe 2. yazılı", days: 9 },
    ],
  );
}

/* =========================== Örnek Açık Lise (4a) =========================== */

type Q = [stem: string, options: [string, string, string, string], answer: "A" | "B" | "C" | "D"];
const AOL_SUBJECTS: { code: string; name: string; credit: number; questions: Q[] }[] = [
  { code: "101", name: "Türk Dili ve Edebiyatı 5", credit: 4, questions: [
    ["Aşağıdakilerden hangisi Tanzimat Dönemi yazarlarındandır?", ["Namık Kemal", "Yahya Kemal", "Orhan Veli", "Sait Faik"], "A"],
    ["“Kitabı masanın üstüne bıraktı.” cümlesinin yüklemi hangisidir?", ["Kitabı", "masanın", "üstüne", "bıraktı"], "D"],
    ["Aşağıdakilerden hangisi bir nazım biçimidir?", ["Roman", "Gazel", "Deneme", "Makale"], "B"],
    ["“Sefiller” romanının yazarı kimdir?", ["Victor Hugo", "Lev Tolstoy", "Charles Dickens", "Jules Verne"], "A"],
    ["Aşağıdaki sözcüklerden hangisi yapım eki almış (türemiş) bir sözcüktür?", ["Kitap", "Gözlük", "Masa", "Deniz"], "B"],
    ["“Çalıkuşu” romanının yazarı kimdir?", ["Halide Edib Adıvar", "Reşat Nuri Güntekin", "Peyami Safa", "Yakup Kadri Karaosmanoğlu"], "B"],
  ] },
  { code: "205", name: "Matematik 3", credit: 4, questions: [
    ["2x + 6 = 14 denkleminde x kaçtır?", ["3", "4", "5", "6"], "B"],
    ["Bir üçgenin iç açılarının toplamı kaç derecedir?", ["90", "180", "270", "360"], "B"],
    ["%20'si 30 olan sayı kaçtır?", ["60", "120", "150", "180"], "C"],
    ["3² + 4² işleminin sonucu kaçtır?", ["7", "14", "25", "49"], "C"],
    ["Kenarları 4 cm ve 6 cm olan dikdörtgenin alanı kaç cm²'dir?", ["10", "20", "24", "48"], "C"],
    ["f(x) = 2x − 1 ise f(3) kaçtır?", ["3", "5", "6", "7"], "B"],
  ] },
  { code: "311", name: "Fizik 2", credit: 2, questions: [
    ["Hızın SI birimi hangisidir?", ["m/s", "km", "N", "J"], "A"],
    ["Kuvvetin birimi hangisidir?", ["Joule", "Newton", "Watt", "Pascal"], "B"],
    ["Sabit hızla düz yolda giden bir aracın ivmesi kaç m/s²'dir?", ["0", "1", "5", "10"], "A"],
    ["Işığın boşluktaki hızı yaklaşık kaç km/s'dir?", ["3 000", "30 000", "300 000", "3 000 000"], "C"],
    ["Elektrik akımının birimi hangisidir?", ["Volt", "Amper", "Ohm", "Watt"], "B"],
    ["Ses aşağıdaki ortamlardan hangisinde yayılamaz?", ["Su", "Hava", "Demir", "Boşluk"], "D"],
  ] },
  { code: "321", name: "Kimya 2", credit: 2, questions: [
    ["Suyun kimyasal formülü hangisidir?", ["CO₂", "H₂O", "NaCl", "O₂"], "B"],
    ["pH değeri 7'den küçük olan çözeltiler nasıl adlandırılır?", ["Bazik", "Nötr", "Asidik", "Tuzlu"], "C"],
    ["Periyodik tabloda yatay sıralara ne ad verilir?", ["Grup", "Periyot", "Blok", "Orbital"], "B"],
    ["Sofra tuzunun kimyasal formülü hangisidir?", ["NaCl", "KCl", "CaCO₃", "HCl"], "A"],
    ["Atom numarası, atomdaki hangi taneciğin sayısını verir?", ["Nötron", "Proton", "Molekül", "İyon"], "B"],
    ["Aşağıdakilerden hangisi bir soy gazdır?", ["Oksijen", "Azot", "Helyum", "Klor"], "C"],
  ] },
  { code: "331", name: "Biyoloji 3", credit: 2, questions: [
    ["Hücrede enerji üretiminden sorumlu organel hangisidir?", ["Ribozom", "Mitokondri", "Golgi cisimciği", "Lizozom"], "B"],
    ["Fotosentez hangi organelde gerçekleşir?", ["Kloroplast", "Çekirdek", "Ribozom", "Koful"], "A"],
    ["DNA'nın yapısında **bulunmayan** baz hangisidir?", ["Adenin", "Guanin", "Urasil", "Sitozin"], "C"],
    ["İnsanın vücut hücrelerinde kaç kromozom bulunur?", ["23", "44", "46", "48"], "C"],
    ["Kanda oksijen taşıyan hücre hangisidir?", ["Alyuvar", "Akyuvar", "Kan pulcuğu", "Nöron"], "A"],
    ["Mendel kalıtım çalışmalarında hangi bitkiyi kullanmıştır?", ["Mısır", "Bezelye", "Buğday", "Fasulye"], "B"],
  ] },
  { code: "412", name: "Tarih 3", credit: 2, questions: [
    ["İstanbul hangi yıl fethedilmiştir?", ["1071", "1299", "1453", "1517"], "C"],
    ["Malazgirt Meydan Muharebesi hangi yıl yapılmıştır?", ["1071", "1176", "1243", "1402"], "A"],
    ["Osmanlı Beyliği'nin kurucusu kimdir?", ["Orhan Bey", "Osman Bey", "I. Murat", "Ertuğrul Gazi"], "B"],
    ["Cumhuriyet hangi yıl ilan edilmiştir?", ["1920", "1921", "1923", "1924"], "C"],
    ["Barbaros Hayreddin Paşa'nın 1538'de kazandığı deniz savaşı hangisidir?", ["İnebahtı", "Preveze", "Çeşme", "Navarin"], "B"],
    ["Lale Devri hangi padişah döneminde yaşanmıştır?", ["III. Ahmet", "II. Mahmut", "IV. Murat", "I. Abdülhamit"], "A"],
  ] },
  { code: "421", name: "Coğrafya 4", credit: 2, questions: [
    ["Türkiye sınırları içinde doğup denize dökülen en uzun akarsu hangisidir?", ["Fırat", "Sakarya", "Kızılırmak", "Dicle"], "C"],
    ["Türkiye'nin yüz ölçümü en büyük gölü hangisidir?", ["Tuz Gölü", "Van Gölü", "Beyşehir Gölü", "Eğirdir Gölü"], "B"],
    ["Ekvator'dan kutuplara doğru gidildikçe ortalama sıcaklık genel olarak nasıl değişir?", ["Artar", "Azalır", "Değişmez", "Önce artar sonra azalır"], "B"],
    ["Türkiye'nin en yüksek dağı hangisidir?", ["Erciyes", "Uludağ", "Ağrı Dağı", "Süphan Dağı"], "C"],
    ["Akdeniz ikliminde yazlar nasıldır?", ["Serin ve yağışlı", "Sıcak ve kurak", "Soğuk ve karlı", "Ilık ve yağışlı"], "B"],
    ["Haritalarda kuzey yönü genellikle hangi kenarı gösterir?", ["Sağ", "Sol", "Üst", "Alt"], "C"],
  ] },
  { code: "511", name: "İngilizce 3", credit: 2, questions: [
    ["“I ___ a student.” cümlesindeki boşluğa hangisi gelir?", ["is", "am", "are", "be"], "B"],
    ["“Book” kelimesinin çoğulu hangisidir?", ["Bookes", "Books", "Bookies", "Booken"], "B"],
    ["“Yesterday I ___ to school.” cümlesindeki boşluğa hangisi gelir?", ["go", "goes", "went", "going"], "C"],
    ["“She ___ English every day.” cümlesindeki boşluğa hangisi gelir?", ["study", "studies", "studying", "studied"], "B"],
    ["“What time ___ it?” cümlesindeki boşluğa hangisi gelir?", ["is", "are", "am", "do"], "A"],
    ["“Kitchen” kelimesinin Türkçe karşılığı hangisidir?", ["Salon", "Mutfak", "Banyo", "Yatak odası"], "B"],
  ] },
  { code: "611", name: "Felsefe 1", credit: 2, questions: [
    ["“Bilgi nedir?” sorusunu inceleyen felsefe dalı hangisidir?", ["Etik", "Estetik", "Epistemoloji", "Ontoloji"], "C"],
    ["Ahlak felsefesine verilen ad hangisidir?", ["Etik", "Mantık", "Metafizik", "Estetik"], "A"],
    ["Varlığı inceleyen felsefe dalı hangisidir?", ["Ontoloji", "Etik", "Estetik", "Siyaset felsefesi"], "A"],
    ["“Düşünüyorum, öyleyse varım.” sözü hangi filozofa aittir?", ["Platon", "Descartes", "Kant", "Aristoteles"], "B"],
    ["Güzeli ve sanatı inceleyen felsefe dalı hangisidir?", ["Estetik", "Etik", "Mantık", "Epistemoloji"], "A"],
    ["Doğru düşünmenin kurallarını inceleyen disiplin hangisidir?", ["Ontoloji", "Estetik", "Mantık", "Etik"], "C"],
  ] },
  { code: "711", name: "Din Kültürü ve Ahlak Bilgisi 4", credit: 2, questions: [
    ["Aşağıdakilerden hangisi İslam'ın beş şartından biri **değildir**?", ["Namaz", "Oruç", "Zekât", "Kurban"], "D"],
    ["Kur'an-ı Kerim'in ilk suresi hangisidir?", ["Bakara", "Fâtiha", "İhlâs", "Yâsîn"], "B"],
    ["Hz. Muhammed'in hicret ettiği şehir hangisidir?", ["Mekke", "Medine", "Taif", "Kudüs"], "B"],
    ["Ramazan ayında tutulan ibadet hangisidir?", ["Hac", "Oruç", "Kurban", "Zekât"], "B"],
    ["Kâbe hangi şehirdedir?", ["Medine", "Kudüs", "Mekke", "Taif"], "C"],
    ["Hz. Muhammed'e ilk vahiy nerede gelmiştir?", ["Hira Mağarası", "Sevr Mağarası", "Uhud Dağı", "Arafat"], "A"],
  ] },
];
/** Geçen yılın 3. dönemi: resmî sonuçları girilmiş dersler (kredi ve kalınan dersin önerisi bu kayıtlardan). */
const AOL_PAST: { code: string; name: string; credit: number }[] = [
  { code: "100", name: "Türk Dili ve Edebiyatı 4", credit: 4 }, { code: "204", name: "Matematik 2", credit: 4 },
  { code: "310", name: "Fizik 1", credit: 2 }, { code: "330", name: "Biyoloji 2", credit: 2 },
  { code: "411", name: "Tarih 2", credit: 2 }, { code: "510", name: "İngilizce 2", credit: 2 },
];

/** Açık lise birimi: hafta sonu kurs grupları, öğrenciler, program ve yoklama. Ders kaydı ve deneme pakette. */
export async function seedAcikLise(prisma: PrismaClient, ownerId: string) {
  await clearUnit(prisma, ownerId, { questions: true });
  const teachers: Record<string, string> = {};
  for (const [name, branch] of [["Tuncay Gürsoy", "Matematik"], ["Ahmet Karaca", "Türkçe"], ["Engin Ulu", "Fen"], ["Mert Aydemir", "Sosyal"]]) {
    teachers[branch] = (await prisma.teacher.create({ data: { ownerId, name, branch } })).id;
  }
  const used = new Set<string>();
  let no = 5001;
  const groups: SeedClass[] = [];
  for (const [gi, name] of ["Cumartesi grubu", "Pazar grubu"].entries()) {
    const cls = await prisma.classroom.create({ data: { ownerId, name, level: "AÖL" } });
    await prisma.student.createMany({ data: people(13 + gi, used).map((p) => ({ ownerId, classroomId: cls.id, studentNo: String(no++), ...p })) });
    groups.push({ id: cls.id, name, students: await prisma.student.findMany({ where: { classroomId: cls.id }, orderBy: { studentNo: "asc" } }) });
    const day = gi === 0 ? 6 : 7;
    const lessons: [string, string, string, string][] = [
      ["Matematik", "Matematik", "10:00", "11:20"], ["Türk Dili ve Edebiyatı", "Türkçe", "11:30", "12:50"],
      ["Fen bilimleri", "Fen", "13:40", "15:00"], ["Tarih ve coğrafya", "Sosyal", "15:10", "16:30"],
    ];
    const slots = [];
    for (const [subject, branch, startTime, endTime] of lessons) {
      const course = await prisma.course.create({ data: { ownerId, classroomId: cls.id, name: subject, kind: "PREP", teacherId: teachers[branch] } });
      slots.push({ ownerId, classroomId: cls.id, teacherId: teachers[branch], courseId: course.id, subject, lessonType: "GRUP", dayOfWeek: day, startTime, endTime });
    }
    await prisma.scheduleSlot.createMany({ data: slots });
  }
  await fillAttendance(prisma, ownerId, new Map(groups.map((g) => [g.id, g.students])), { absentP: () => 0.12 });
  // Önceki kredi: öğrencinin başka okullardan ya da geçmiş yıllardan getirdiği toplam kredi
  for (const st of groups.flatMap((g) => g.students)) {
    await prisma.student.update({ where: { id: st.id }, data: { priorCredit: Math.round(rand(40, 140)) } });
  }
  await seedCalendar(prisma, ownerId, [
    { kind: "MEETING", title: "AÖL bilgilendirme toplantısı", startDate: ahead(4), endDate: ahead(4), note: "Cumartesi 13:00", parentVisible: true },
  ]);
  return groups;
}

export async function seedAcikLisePaket(prisma: PrismaClient, ownerId: string, year: YearContext) {
  const students = await prisma.student.findMany({ where: { ownerId }, orderBy: { studentNo: "asc" } });
  // Ders kataloğu (resmî ders kodlarıyla)
  const listed = await listSubjects(ownerId);
  const existing = new Map(listed.map((s) => [s.code, s]));
  const byName = new Map(listed.map((s) => [s.name, s]));
  // Müfredattan önce açılmış ders (backfill önerilen kodla açar) resmî koduna çekilir
  const subject = async (code: string, name: string) => {
    const found = existing.get(code) ?? byName.get(name);
    if (!found) return createSubject(ownerId, { code, name });
    if (found.code !== code) await prisma.subject.update({ where: { id: found.id }, data: { code } });
    return found;
  };
  const current: ((typeof AOL_SUBJECTS)[number] & { id: string })[] = [];
  for (const s of AOL_SUBJECTS) current.push({ ...s, id: (await subject(s.code, s.name)).id });
  const past: ((typeof AOL_PAST)[number] & { id: string })[] = [];
  for (const s of AOL_PAST) past.push({ ...s, id: (await subject(s.code, s.name)).id });

  // Bu dönemin dersleri: her öğrenci 4–6 ders; geçen yıl kaldığı ders yeniden kayıtlı görünür
  const skill = new Map(students.map((s) => [s.id, rand(0.3, 0.9)]));
  const take = <T,>(list: T[], n: number) => [...list].sort(() => Math.random() - 0.5).slice(0, n);
  const rows = students.flatMap((st) => {
    const chosen = take(current, 4 + Math.floor(Math.random() * 3));
    return chosen.map((c, i) => ({
      academicYearId: year.id, term: 1, studentId: st.id, subjectId: c.id, sourceCode: c.code, sourceName: c.name,
      coursePeriod: Number(c.name.match(/\d+$/)?.[0] ?? 1), category: i % 4 === 3 ? "Seçmeli" : "Zorunlu", credit: c.credit, session: String(1 + (i % 2)),
    }));
  });
  await prisma.studentPeriodCourse.createMany({ data: rows });

  // Geçen yılın 3. dönemi ve resmî sonuçları (geçme puanı 50)
  const prevYear = await prisma.academicYear.create({ data: { ownerId, year: year.year - 1, startsOn: `${year.year - 1}-09-08`, endsOn: `${year.year}-06-26`, active: false } });
  const pastRows = students.flatMap((st) => take(past, 3 + Math.floor(Math.random() * 3)).map((c) => ({ st, c })));
  await prisma.studentPeriodCourse.createMany({
    data: pastRows.map(({ st, c }) => ({
      academicYearId: prevYear.id, term: 3, studentId: st.id, subjectId: c.id, sourceCode: c.code, sourceName: c.name,
      coursePeriod: Number(c.name.match(/\d+$/)?.[0] ?? 1), category: "Zorunlu", credit: c.credit, session: "1",
    })),
  });
  await prisma.officialExamResult.createMany({
    data: pastRows.map(({ st, c }) => ({
      academicYearId: prevYear.id, term: 3, studentId: st.id, subjectId: c.id,
      score: Math.random() < 0.06 ? null : Math.round(clamp(skill.get(st.id)! * 100 + rand(-22, 18), 10, 100)),
    })),
  });

  // Soru havuzu ve dönem denemesi: her öğrenciye yalnız kayıtlı olduğu derslerden kişisel kitapçık
  const items = new Map<string, string[]>();
  for (const s of current) {
    const { ids } = await createWrittenItems(
      ownerId,
      s.questions.map(([stem, options, answer]) => ({ subject: s.name, stem, options, answer, type: "MC" })),
      s.questions.map(() => null),
    );
    items.set(s.id, ids);
  }
  const setup = {
    name: "1. dönem hazırlık denemesi", date: ymd(daysAgo(6)), academicYearId: year.id, term: 1, choices: 4,
    studentIds: students.map((s) => s.id), sets: current.map((s) => ({ subjectId: s.id, items: items.get(s.id)! })),
  };
  const draft = await previewPeriodExam(ownerId, setup);
  const { id: examId } = await createPeriodExam(ownerId, { ...setup, approval: draft.approval, requestId: draft.requestId });
  // Optik okutulmuş gibi: öğrencinin başarısına göre cevaplar (iki öğrenci denemeye girmedi)
  const exam = await prisma.exam.findUniqueOrThrow({ where: { id: examId } });
  const sections = JSON.parse(exam.sections) as { subjectId: string; count: number; keyA: string }[];
  const participants = await prisma.examParticipant.findMany({ where: { examId } });
  for (const [pi, p] of participants.entries()) {
    if (pi % 13 === 12) continue;
    const assigned = new Set(JSON.parse(p.subjectIds) as string[]);
    const sk = skill.get(p.studentId)!;
    let answers = "";
    for (const s of sections.filter((x) => assigned.has(x.subjectId))) {
      for (const key of s.keyA) {
        const r = Math.random();
        answers += r < 0.08 ? " " : r < 0.08 + sk ? key : LETTERS[Math.floor(Math.random() * 4)];
      }
    }
    await prisma.examParticipant.update({ where: { examId_studentId: { examId, studentId: p.studentId } }, data: { answers, gradedAt: daysAgo(5) } });
  }

  // Resmî sınav takvimi (Özet'te kalan gün)
  await createEvent(ownerId, { kind: "OFFICIAL_EXAM", title: "AÖL 1. dönem sınavları", startDate: ahead(12), endDate: ahead(13), parentVisible: true });
}
