import { prisma } from "@/shared/db";
import { invalid } from "@/shared/errors";
import { addDays, dayOfWeek, ymd } from "@/shared/date";
import { issueAccessLink } from "@/modules/identity/server";
import {
  activateAcademicYear, createAcademicYear, createClassroom, importStudents, listStudents, setMentorClasses, startPlacementsAtYearStart,
} from "@/modules/enrollment/server";
import { createCourse, createSlots, createTeacher, lessonsBetween, takeAttendance } from "@/modules/schedule/server";
import { defaultPlanStart, schoolYearOf } from "@/modules/planning";
import { addNationalHolidays, createEvent, createPlan, findPlan, holidaysBetween, setTopicDone } from "@/modules/planning/server";
import { loadSampleCurriculum } from "@/modules/curriculum/server";
import { createHomework, homeworkDueBetween, setHomeworkStatuses } from "@/modules/homework/server";
import { EXAM_TYPES, LETTERS } from "@/modules/exams";
import { createExam, importResults, updateExam } from "@/modules/exams/server";
import { RUBRIC_PRESETS } from "@/modules/assessment";
import { createAssessment, createRubric, saveScore } from "@/modules/assessment/server";
import {
  CLASSES, EXAM_CLASSES, EXAMS, FIRST_NAMES, HISTORY_DAYS, HOMEWORK_TITLES, LAST_NAMES, MENTORS, PARENT_FIRST_NAMES, PERIODS, PLAN_SOURCES,
  STUDENTS_PER_CLASS, SUBJECTS,
} from "./data";

/**
 * Örnek kurumun verisi. Her kayıt sahibi olan modülün kendi fonksiyonuyla yazılır (ekrandan girilmiş gibi doğrulanır).
 * Rastgelelik anahtardan türetilir (aynı öğrenci + gün hep aynı sonucu verir): "Bugüne getir" eski günlerle tutarlı devam eder.
 */

/** 0 ≤ r < 1, anahtara bağlı (FNV-1a). */
export function rand(key: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x45d9f3b);
  h ^= h >>> 16;
  return (h >>> 0) / 2 ** 32;
}

/** Öğrencinin "profili": başarı (0–1) ve risk (sık devamsız, ödevi aksak). */
export function profile(studentId: string) {
  const risk = rand(`${studentId}:risk`) < 0.08;
  return { ability: risk ? 0.3 + rand(`${studentId}:a`) * 0.15 : 0.4 + rand(`${studentId}:a`) * 0.52, risk };
}

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const isWeekday = (d: string) => dayOfWeek(d) <= 5;
/** Hafta sonuna düşen tarihi önceki Cuma'ya çeker. */
const weekday = (d: string) => (dayOfWeek(d) === 6 ? addDays(d, -1) : dayOfWeek(d) === 7 ? addDays(d, -2) : d);

/** Kurulum: yıl, tatiller, sınıflar, öğretmenler, dersler, program, öğrenciler, müfredat, planlar, denemeler, notlar. */
export async function setupSample(ownerId: string, today = ymd()) {
  const year = schoolYearOf(today);
  const startsOn = defaultPlanStart(year);
  const academicYear = await createAcademicYear(ownerId, { year, startsOn, endsOn: `${year + 1}-06-26` });
  await activateAcademicYear(ownerId, academicYear.id);

  await addNationalHolidays(ownerId, year);
  await createEvent(ownerId, { title: "Birinci dönem ara tatili", kind: "HOLIDAY", startDate: `${year}-11-10`, endDate: `${year}-11-14` });
  await createEvent(ownerId, { title: "Yarıyıl tatili", kind: "HOLIDAY", startDate: `${year + 1}-01-19`, endDate: `${year + 1}-01-30` });

  const classes: { id: string; name: string }[] = [];
  for (const name of CLASSES) {
    const c = await createClassroom(ownerId, { name, level: name.split("-")[0] });
    classes.push({ id: c.id, name });
  }

  const teachers: { id: string; name: string; role: string }[] = [];
  for (const s of SUBJECTS) {
    const t = await createTeacher(ownerId, { name: s.teacher, branch: s.branch });
    teachers.push({ id: t.id, name: t.name, role: t.role });
  }
  for (const m of MENTORS) {
    const t = await createTeacher(ownerId, { name: m.name, role: "MENTOR" });
    await setMentorClasses(ownerId, t.id, m.classes.map((i) => classes[i].id));
    teachers.push({ id: t.id, name: t.name, role: t.role });
  }
  for (const t of teachers) await issueAccessLink(ownerId, t);

  // Dersler: her sınıfa bütün dersler, dersin öğretmeniyle
  const courseOf = new Map<string, string>();
  for (const c of classes) {
    for (const [i, s] of SUBJECTS.entries()) {
      const course = await createCourse(ownerId, { classroomId: c.id, name: s.name, kind: s.kind, teacherId: teachers[i].id });
      courseOf.set(`${c.id}|${s.name}`, course.id);
    }
  }

  // Program: aynı saatte dört sınıfta dört ayrı ders (öğretmen çakışmaz); dersler gün gün döner
  for (const [ci, c] of classes.entries()) {
    for (let day = 1; day <= 5; day++) {
      for (const [p, [startTime, endTime]] of PERIODS.entries()) {
        const si = ((day - 1) * PERIODS.length + p + ci) % SUBJECTS.length;
        const s = SUBJECTS[si];
        await createSlots(ownerId, {
          classroomId: c.id, teacherId: teachers[si].id, courseId: courseOf.get(`${c.id}|${s.name}`), lessonType: "GRUP", dayOfWeeks: [day], startTime, endTime,
        });
      }
    }
  }

  // Öğrenciler: ad + soyad eşleri tekrarlanmaz; veli adı soyadla aynı
  const used = new Set<string>();
  const rows = CLASSES.flatMap((className, ci) =>
    Array.from({ length: STUDENTS_PER_CLASS }, (_, i) => {
      let k = 0;
      let first: string, last: string;
      do {
        first = FIRST_NAMES[Math.floor(rand(`${ownerId}:f:${ci}:${i}:${k}`) * FIRST_NAMES.length)];
        last = LAST_NAMES[Math.floor(rand(`${ownerId}:l:${ci}:${i}:${k}`) * LAST_NAMES.length)];
        k++;
      } while (used.has(`${first} ${last}`));
      used.add(`${first} ${last}`);
      const parent = PARENT_FIRST_NAMES[Math.floor(rand(`${ownerId}:p:${ci}:${i}`) * PARENT_FIRST_NAMES.length)];
      return { firstName: first, lastName: last, className, parentName: `${parent} ${last}` };
    }),
  );
  const imported = await importStudents(ownerId, rows);
  if (imported.errors.length) throw invalid(`Öğrenciler eklenemedi: ${imported.errors[0]}`);
  // Örnek veride öğrenciler yıl başından beri sınıfta (geçmiş yoklama ve denemeler o günkü sınıfı arar)
  await startPlacementsAtYearStart(ownerId, academicYear.id);
  const roster = new Map<string, { id: string; studentNo: string }[]>();
  for (const c of classes) roster.set(c.id, (await listStudents(ownerId, { inClass: c.id })).map((s) => ({ id: s.id, studentNo: s.studentNo })));

  await prisma.$transaction((tx) => loadSampleCurriculum(ownerId, tx), { timeout: 30_000 });

  // Yıllık planlar: geçmiş haftaların konuları işlendi; 10-A Matematik iki konu geride
  for (const [ci, c] of classes.entries()) {
    for (const [subject, source] of Object.entries(PLAN_SOURCES)) {
      const plan = await createPlan(ownerId, { classroomId: c.id, subject, year, startDate: startsOn, source });
      const full = await findPlan(ownerId, plan.id);
      const past = (full?.items ?? []).filter((it) => addDays(it.endWeek, 4) < today);
      const behind = ci === 1 && subject === "Matematik" ? 2 : 0;
      for (const it of past.slice(0, Math.max(0, past.length - behind))) {
        await setTopicDone(ownerId, it.id, { done: true, date: addDays(it.endWeek, 3) });
      }
    }
  }

  // Denemeler: 11 ve 12. sınıflar; her denemede biraz ilerleme
  const examRoster = classes.filter((c) => EXAM_CLASSES.includes(c.name)).flatMap((c) => roster.get(c.id) ?? []);
  for (const [ei, e] of EXAMS.entries()) {
    const date = weekday(addDays(today, -e.daysAgo));
    const exam = await createExam(ownerId, { name: e.name, type: e.type, date, booklets: 1 });
    const type = EXAM_TYPES[e.type];
    const letters = [...LETTERS.slice(0, type.choices)];
    const sections = type.sections.map((s, si) => ({
      name: s.name, count: s.count,
      keyA: Array.from({ length: s.count }, (_, q) => letters[Math.floor(rand(`${exam.id}:${si}:${q}`) * letters.length)]).join(""),
    }));
    await updateExam(ownerId, exam.id, { sections, booklets: 1 });
    const rows = examRoster
      .filter((s) => !profile(s.id).risk || rand(`${s.id}:${exam.id}:absent`) > 0.4)
      .map((s) => {
        const { ability } = profile(s.id);
        const answers = sections.map((sec, si) =>
          [...sec.keyA].map((key, q) => {
            const r = rand(`${s.id}:${exam.id}:${si}:${q}`);
            const p = clamp(ability * 0.85 + ei * 0.04 + (si === 2 ? -0.08 : 0));
            if (r < p) return key;
            if (r < p + (1 - p) * 0.4) return " ";
            const wrong = letters.filter((l) => l !== key);
            return wrong[Math.floor(rand(`${s.id}:${exam.id}:${si}:${q}:w`) * wrong.length)];
          }).join(""),
        ).join("");
        return { studentNo: s.studentNo, booklet: "A", answers };
      });
    await importResults(ownerId, exam.id, { rows, source: "MANUAL" });
  }

  // Puan cetvelleri ve sözlü / yazılı / uygulama notları
  const rubric = new Map<string, { id: string; max: number[] }>();
  for (const r of RUBRIC_PRESETS) {
    const created = await createRubric(ownerId, r);
    rubric.set(r.name, { id: created.id, max: r.criteria.map((c) => c.max) });
  }
  const assessments: { subject: string; rubric: string; type: string; daysAgo: number; title: string }[] = [
    { subject: "Kur'an-ı Kerim", rubric: "Kur'an okuma", type: "ORAL", daysAgo: 20, title: "Yüzünden okuma" },
    { subject: "Kur'an-ı Kerim", rubric: "Ezber", type: "ORAL", daysAgo: 6, title: "Âyetü'l-Kürsî ezberi" },
    { subject: "Matematik", rubric: "Yazılı (100 puan)", type: "WRITTEN", daysAgo: 15, title: "1. yazılı" },
    { subject: "Bilişim Teknolojileri", rubric: "Proje / uygulama", type: "PRACTICE", daysAgo: 9, title: "Web sayfası projesi" },
  ];
  for (const c of classes) {
    for (const a of assessments) {
      const r = rubric.get(a.rubric);
      if (!r) continue;
      const created = await createAssessment(ownerId, {
        courseId: courseOf.get(`${c.id}|${a.subject}`), rubricId: r.id, type: a.type, date: weekday(addDays(today, -a.daysAgo)), title: a.title,
      });
      for (const s of roster.get(c.id) ?? []) {
        const { ability, risk } = profile(s.id);
        if (risk && rand(`${s.id}:${created.id}:absent`) < 0.3) {
          await saveScore(ownerId, created.id, { studentId: s.id, absent: true });
          continue;
        }
        const scores = r.max.map((max, i) => Math.round(max * clamp(ability + (rand(`${s.id}:${created.id}:${i}`) - 0.5) * 0.25, 0.1)));
        await saveScore(ownerId, created.id, { studentId: s.id, scores });
      }
    }
  }

  return { classes: classes.length, students: imported.created, teachers: teachers.length };
}

/**
 * [from, today] aralığının günlük işleri: yoklamalar ve haftalık ödevler. Kurulumda son dört hafta için, "Bugüne getir"de
 * son getirmeden bu yana çalışır. Yoklaması alınmış ders ve var olan ödev tekrar yazılmaz. Bugün yalnızca ilk iki dersin
 * yoklaması alınır (Özet'te "8 / 16 yoklama alındı" gibi görünür); teslimi bugünden önce olan ödevler işaretlenir.
 */
export async function fillActivity(ownerId: string, from: string, today = ymd()) {
  const [byDay, holidays] = await Promise.all([lessonsBetween(ownerId, from, today), holidaysBetween(ownerId, from, today)]);
  const rosterCache = new Map<string, { id: string }[]>();
  const rosterOf = async (classroomId: string) => {
    const cached = rosterCache.get(classroomId);
    if (cached) return cached;
    const list = await listStudents(ownerId, { inClass: classroomId });
    rosterCache.set(classroomId, list);
    return list;
  };

  let lessons = 0;
  for (const [day, list] of byDay) {
    if (!isWeekday(day)) continue;
    const off = holidays.onDay(day);
    for (const l of list) {
      if (l.taken || l.extra || !l.slotId) continue;
      if (off.some((h) => !h.classroomId || h.classroomId === l.classroomId)) continue;
      if (day === today && l.startTime >= PERIODS[2][0]) continue;
      const statuses: Record<string, string> = {};
      for (const s of await rosterOf(l.classroomId)) {
        const { risk } = profile(s.id);
        const absentToday = rand(`${s.id}:${day}:absent`) < (risk ? 0.22 : 0.03);
        statuses[s.id] = absentToday ? "ABSENT" : rand(`${s.id}:${day}:${l.slotId}:late`) < 0.03 ? "LATE" : "PRESENT";
      }
      await takeAttendance(ownerId, { date: day, slotId: l.slotId, statuses });
      lessons++;
    }
  }

  // Ödevler: her sınıfa her hafta bir ödev (Perşembe teslim); dersler sırayla döner. Gelecek haftanınki de verilir.
  const classes = [...new Set([...byDay.values()].flat().map((l) => l.classroomId))].sort();
  const subjects = Object.keys(HOMEWORK_TITLES);
  let homework = 0;
  for (let monday = addDays(from, 1 - dayOfWeek(from)); monday <= addDays(today, 7); monday = addDays(monday, 7)) {
    const existing = await homeworkDueBetween(ownerId, monday, addDays(monday, 6));
    const week = Math.round((Date.parse(monday) - Date.parse("2020-01-06")) / (7 * 86_400_000));
    for (const [ci, classroomId] of classes.entries()) {
      if (existing.some((h) => h.classroomId === classroomId)) continue;
      const subject = subjects[(week + ci) % subjects.length];
      const titles = HOMEWORK_TITLES[subject];
      await createHomework(ownerId, { classroomId, subject, title: titles[week % titles.length], dueDate: addDays(monday, 3) });
      homework++;
    }
  }
  // Teslimi geçmiş ödevler işaretlenir; bir hafta geriden başlanır (sonuçlar anahtara bağlı, tekrar yazmak aynı değeri verir)
  const due = await homeworkDueBetween(ownerId, addDays(from, -7), addDays(today, -1));
  for (const h of due) {
    const updates = (await rosterOf(h.classroomId)).map((s) => {
      const { ability, risk } = profile(s.id);
      const r = rand(`${s.id}:${h.id}:hw`);
      const done = risk ? 0.45 : 0.45 + ability * 0.5;
      return { studentId: s.id, status: r < done ? "DONE" : r < done + 0.1 ? "PARTIAL" : "NOT_DONE" };
    });
    await setHomeworkStatuses(ownerId, h.id, { updates });
  }
  return { lessons, homework, marked: due.length };
}

export const historyStart = (today = ymd()) => addDays(today, -HISTORY_DAYS);
