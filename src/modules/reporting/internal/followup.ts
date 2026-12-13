import { activeAcademicYear } from "@/modules/enrollment/server";
import { prisma } from "@/shared/db";
import { addDays, fmtDay, startOfDay, ymd } from "@/shared/date";
import { lessonsBetween } from "@/modules/schedule/server";
import { holidaysBetween, planOverview } from "@/modules/planning/server";
import { schoolYearOf } from "@/modules/planning";
import { ASSESSMENT_TYPES, parseCriteria } from "@/modules/assessment";
import { splitOutliers } from "@/shared/stats";
import { repeatedOutcomeNeeds } from "../outcome-attention";

/*
 * Takibat (okuma modeli): "Dikkat isteyenler", sınıf karşılaştırması, ders analizi, öğretmen etkinliği.
 * Her satır bir sonraki adımı gösterecek kadar açıklama taşır. Ölçekler farklı olduğu için notlar yüzdedir.
 * `classIds`: kapsam (etüt mesulünde kendi sınıfları); null = bütün kurum.
 */

export const FOLLOW_RULES = {
  absentDays: 14,
  absentMin: 3,
  /** Devamsızlık oranı eşiği (son 14 gündeki derslerine göre); kalabalık programda tek başına sayı yanıltır */
  absentRate: 0.15,
  dropPoints: 15,
  lowAvg: 50,
  quietDays: 30,
  entryDays: 7,
  homeworkDays: 30,
  homeworkMissMin: 2,
};

type Reason = { kind: "attendance" | "grade" | "homework" | "outlier" | "outcome"; text: string;
  evidence?: { examId: string; resultId: string; label: string }[]; outcomeId?: string; canPractice?: boolean };
export type AttentionStudent = { id: string; name: string; classroom: string; reasons: Reason[] };

const pct = (n: number) => `%${Math.round(n)}`;
const fmt2 = (n: number) => n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const meanOf = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

/**
 * Gruplar içinde (bir değerlendirme ya da bir deneme × sınıf) uç değerler: kayıt id → "low" | "high".
 * Her grup kendi içinde değerlendirilir; 8 kişiden az grup atlanır (bkz. shared/stats).
 */
function outlierMarks<T>(groups: Iterable<T[]>, value: (t: T) => number, id: (t: T) => string) {
  const marks = new Map<string, "low" | "high">();
  for (const list of groups) {
    const s = splitOutliers(list, value);
    for (const x of s.low) marks.set(id(x), "low");
    for (const x of s.high) marks.set(id(x), "high");
  }
  return marks;
}

const groupBy = <T>(list: T[], key: (t: T) => string) => {
  const m = new Map<string, T[]>();
  for (const x of list) m.set(key(x), [...(m.get(key(x)) ?? []), x]);
  return m;
};
/** Sorgular `percent: { not: null }` ile süzülse de tip bunu bilmez; yüzdesi olanları tipi daraltarak bırakır. */
const withPercent = <T extends { percent: number | null }>(list: T[]) =>
  list.flatMap((x) => (x.percent === null ? [] : [{ ...x, percent: x.percent }]));
const shortDate = (d: string) => fmtDay(d, { day: "numeric", month: "short" });

/** Kapsamdaki öğrenciler (ana sınıf ya da ek üyelik), kurum dışı hariç. */
async function scopeStudents(ownerId: string, classIds: string[] | null) {
  return prisma.student.findMany({
    where: {
      ownerId,
      external: false,
      ...(classIds ? { OR: [{ classroomId: { in: classIds } }, { memberships: { some: { classroomId: { in: classIds } } } }] } : { classroomId: { not: null } }),
    },
    include: { classroom: { select: { name: true } } },
  });
}

/** Son `days` günde yoklaması alınmamış (tatil olmayan) dersler; öğretmene göre. */
async function missingEntries(ownerId: string, today: string, days: number, classIds: string[] | null) {
  const out: { teacherId: string; teacher: string; classroom: string; subject: string; date: string; startTime: string; slotId: string | null; sessionId: string | null }[] = [];
  const from = addDays(today, -days);
  const to = addDays(today, -1);
  const [byDay, holidays] = await Promise.all([lessonsBetween(ownerId, from, to), holidaysBetween(ownerId, from, to)]);
  for (let i = 1; i <= days; i++) {
    const d = addDays(today, -i);
    const dayHolidays = holidays.onDay(d);
    for (const l of byDay.get(d) ?? []) {
      if (l.taken || (classIds && !classIds.includes(l.classroomId))) continue;
      if (dayHolidays.some((h) => !h.classroomId || h.classroomId === l.classroomId)) continue;
      out.push({ teacherId: l.teacherId, teacher: l.teacher, classroom: l.classroom, subject: l.subject, date: d, startTime: l.startTime, slotId: l.slotId, sessionId: l.sessionId });
    }
  }
  return out;
}

/** Dikkat isteyenler: öğrenciler (devam, not, ödev), sessiz dersler, geride planlar, eksik girişler. */
export async function attention(ownerId: string, today: string, classIds: string[] | null) {
  const active = await activeAcademicYear(ownerId);
  const academicYearId = active?.id ?? null;
  const R = FOLLOW_RULES;
  const students = await scopeStudents(ownerId, classIds);
  const ids = students.map((s) => s.id);
  const byId = new Map<string, AttentionStudent>(
    students.map((s) => [s.id, { id: s.id, name: `${s.firstName} ${s.lastName}`, classroom: s.classroom?.name ?? "", reasons: [] }]),
  );

  // Devam: son 14 gün ve önceki 14 gün
  const from2 = addDays(today, -2 * R.absentDays);
  const from1 = addDays(today, -R.absentDays);
  const att = await prisma.attendance.findMany({
    where: { studentId: { in: ids }, session: { date: { gte: from2, lt: today } } },
    select: { studentId: true, status: true, session: { select: { date: true } } },
  });
  const recent = new Map<string, number>();
  const lessons = new Map<string, number>();
  const before = new Map<string, number>();
  for (const a of att) {
    const isRecent = a.session.date >= from1;
    if (isRecent) lessons.set(a.studentId, (lessons.get(a.studentId) ?? 0) + 1);
    if (a.status !== "ABSENT") continue;
    const m = isRecent ? recent : before;
    m.set(a.studentId, (m.get(a.studentId) ?? 0) + 1);
  }
  for (const [id, n] of recent) {
    const total = lessons.get(id) ?? 0;
    if (n < R.absentMin || n / total < R.absentRate) continue;
    byId.get(id)?.reasons.push({ kind: "attendance", text: `Son ${R.absentDays} günde ${total} dersin ${n} tanesine gelmedi (önceki ${R.absentDays} günde ${before.get(id) ?? 0})` });
  }

  // Not: aynı derste son iki not arasında düşüş ya da son 30 gün ortalaması düşük
  const quietFrom = addDays(today, -R.quietDays);
  const scores = withPercent(
    await prisma.assessmentScore.findMany({
      where: { studentId: { in: ids }, absent: false, percent: { not: null } },
      select: { studentId: true, percent: true, assessment: { select: { date: true, course: { select: { id: true, name: true } } } } },
      orderBy: { assessment: { date: "desc" } },
    }),
  );
  const byStudentCourse = new Map<string, typeof scores>();
  for (const s of scores) {
    const k = `${s.studentId}|${s.assessment.course.id}`;
    byStudentCourse.set(k, [...(byStudentCourse.get(k) ?? []), s]);
  }
  // Öğrenci × ders not gerekçesi: aynı derste uç değer de varsa ayrı satır açılmaz, bu satıra eklenir
  const notReason = new Map<string, Reason>();
  for (const [k, list] of byStudentCourse) {
    const st = byId.get(list[0].studentId);
    if (!st) continue;
    const course = list[0].assessment.course.name;
    let r: Reason | null = null;
    if (list.length >= 2 && list[1].percent - list[0].percent >= R.dropPoints) {
      r = { kind: "grade", text: `${course}: ${pct(list[1].percent)} → ${pct(list[0].percent)}` };
    } else {
      const last30 = list.filter((x) => x.assessment.date >= quietFrom);
      const avg = last30.length ? last30.reduce((a, x) => a + x.percent, 0) / last30.length : null;
      if (avg !== null && avg < R.lowAvg) r = { kind: "grade", text: `${course} ortalaması ${pct(avg)}` };
    }
    if (r) {
      st.reasons.push(r);
      notReason.set(k, r);
    }
  }

  // Ödev: son 30 günde yapılmayanlar
  const hw = await prisma.homeworkStatus.groupBy({
    by: ["studentId"],
    where: { studentId: { in: ids }, status: "NOT_DONE", homework: { dueDate: { gte: startOfDay(addDays(today, -R.homeworkDays)), lt: startOfDay(today) } } },
    _count: true,
  });
  for (const h of hw) {
    if (h._count >= R.homeworkMissMin) byId.get(h.studentId)?.reasons.push({ kind: "homework", text: `Son ${R.homeworkDays} günde ${h._count} ödevi yapmadı` });
  }

  // Uç değer: son 30 günde bir sözlü / yazılıda ya da denemede kendi grubunun çok altında kalan sonuç.
  // Ortalamalardan ayrılan öğrenci kaybolmasın diye düğmeden bağımsız olarak her zaman listelenir.
  const assessScores = withPercent(
    await prisma.assessmentScore.findMany({
      where: { absent: false, percent: { not: null }, assessment: { ownerId, date: { gte: quietFrom }, ...(classIds ? { course: { classroomId: { in: classIds } } } : {}) } },
      select: { id: true, studentId: true, percent: true, assessmentId: true, assessment: { select: { date: true, type: true, course: { select: { id: true, name: true } } } } },
    }),
  );
  const byAssessment = groupBy(assessScores, (x) => x.assessmentId);
  const aMarks = outlierMarks(byAssessment.values(), (x) => x.percent, (x) => x.id);
  for (const x of assessScores) {
    if (aMarks.get(x.id) !== "low") continue;
    // x kendi grubunda olduğundan grup boş değildir; ortalama her zaman vardır
    const avg = meanOf(byAssessment.get(x.assessmentId)?.map((y) => y.percent) ?? []);
    if (avg === null) continue;
    const same = notReason.get(`${x.studentId}|${x.assessment.course.id}`);
    if (same) {
      if (!same.text.includes("grubun çok altında")) same.text += `; ${shortDate(x.assessment.date)} ${pct(x.percent)} ile grubun çok altında (ort. ${pct(avg)})`;
      continue;
    }
    byId.get(x.studentId)?.reasons.push({
      kind: "outlier",
      text: `${x.assessment.course.name} ${ASSESSMENT_TYPES[x.assessment.type]?.short.toLocaleLowerCase("tr-TR") ?? ""} (${shortDate(x.assessment.date)}): ${pct(x.percent)}, grubun çok altında (ort. ${pct(avg)})`,
    });
  }
  const examRows = await prisma.examResult.findMany({
    where: { studentId: { in: ids }, exam: { ownerId, targetStudentId: null, date: { gte: startOfDay(quietFrom) } } },
    select: { id: true, studentId: true, totalNet: true, examId: true, exam: { select: { name: true } }, student: { select: { classroomId: true } } },
  });
  // Deneme: sınıf içinde (sınıfın kapsam dışı öğrencileri de karşılaştırmaya girer)
  const examPeers = examRows.length
    ? await prisma.examResult.findMany({
        where: { examId: { in: [...new Set(examRows.map((r) => r.examId))] }, student: { classroomId: { in: [...new Set(examRows.map((r) => r.student.classroomId).filter((c): c is string => !!c))] } } },
        select: { id: true, totalNet: true, examId: true, student: { select: { classroomId: true } } },
      })
    : [];
  const byExamClass = groupBy(examPeers, (r) => `${r.examId}|${r.student.classroomId}`);
  const eMarks = outlierMarks(byExamClass.values(), (r) => r.totalNet, (r) => r.id);
  for (const r of examRows) {
    if (eMarks.get(r.id) !== "low") continue;
    // r de kendi grubunda (aynı deneme × sınıf) olduğundan ortalama her zaman vardır
    const avg = meanOf(byExamClass.get(`${r.examId}|${r.student.classroomId}`)?.map((y) => y.totalNet) ?? []);
    if (avg === null) continue;
    byId.get(r.studentId)?.reasons.push({ kind: "outlier", text: `${r.exam.name}: ${fmt2(r.totalNet)} net, sınıfının çok altında (ort. ${fmt2(avg)}). Kitapçık / okuma hatası olabilir.` });
  }

  const attempts = ids.length ? await prisma.examResult.findMany({
    where: { studentId: { in: ids }, exam: { ownerId, purpose: "EXAM", date: { gte: startOfDay(quietFrom), lt: startOfDay(addDays(today, 1)) },
      sections: { contains: '"outcomeIds"' }, ...(classIds ? { OR: [{ courseId: null }, { course: { classroomId: { in: classIds } } }] } : {}) } },
    select: { id: true, studentId: true, answers: true, booklet: true, exam: { select: { id: true, date: true, sections: true } } },
  }) : [];
  const needs = repeatedOutcomeNeeds(attempts);
  const outcomeTopics = needs.length ? await prisma.curriculumTopic.findMany({
    where: { ownerId, id: { in: [...new Set(needs.map((row) => row.outcomeId))] } },
    select: { id: true, subject: true, topic: true },
  }) : [];
  const outcomeNames = new Map(outcomeTopics.map((row) => [row.id, row]));
  const byPriority = (a: typeof needs[number], b: typeof needs[number]) =>
    (a.measures[0].correct / a.measures[0].total) - (b.measures[0].correct / b.measures[0].total)
    || b.measures[0].date.getTime() - a.measures[0].date.getTime();
  for (const { studentId, outcomeId, measures } of [...needs].sort(byPriority)) {
    const row = outcomeNames.get(outcomeId);
    const student = byId.get(studentId);
    if (!row || !student || student.reasons.filter((reason) => reason.kind === "outcome").length >= 2) continue;
    const evidence = measures.map(({ date, correct, total, examId, resultId }) => ({
      label: `${shortDate(ymd(date))} · ${correct}/${total} doğru`, examId, resultId,
    }));
    student.reasons.push({
      kind: "outcome", text: `${row.subject} · ${row.topic}. Son iki denemede doğru oranı %50’nin altında.`, evidence, outcomeId,
      canPractice: measures[0].canPractice,
    });
  }

  // Sessiz dersler: son 30 günde hiç sözlü / yazılı yapılmamış (etüt ve deneme ile ölçülen hazırlık dersleri hariç)
  const courses = await prisma.course.findMany({
    where: { ownerId, archivedAt: null, classroom: { archivedAt: null, academicYearId }, kind: { notIn: ["STUDY", "PREP"] }, ...(classIds ? { classroomId: { in: classIds } } : {}) },
    include: { classroom: { select: { name: true } }, teacher: { select: { name: true } }, assessments: { select: { date: true }, orderBy: { date: "desc" }, take: 1 } },
  });
  const quiet = courses
    .filter((c) => !c.assessments[0] || c.assessments[0].date < quietFrom)
    .map((c) => ({ classroomId: c.classroomId, classroom: c.classroom.name, course: c.name, teacher: c.teacher?.name ?? null, last: c.assessments[0]?.date ?? null, external: c.external }))
    .sort((a, b) => a.classroom.localeCompare(b.classroom, "tr", { numeric: true }) || a.course.localeCompare(b.course, "tr"));

  // Plana göre geride kalan dersler
  const plans = (await planOverview(ownerId, active?.year ?? schoolYearOf(today), today))
    .flatMap(({ plan, ...p }) =>
      plan && plan.progress.behindWeeks > 0 && (!classIds || classIds.includes(p.classroomId))
        ? [{ planId: plan.id, classroom: p.classroom, subject: p.subject, teachers: p.teachers, behindWeeks: plan.progress.behindWeeks, late: plan.progress.late }]
        : [],
    )
    .sort((a, b) => b.behindWeeks - a.behindWeeks);

  // Girişi eksik dersler (son 7 gün), öğretmene göre
  const missing = await missingEntries(ownerId, today, R.entryDays, classIds);
  const byTeacher = new Map<string, { teacherId: string; teacher: string; count: number; lessons: typeof missing }>();
  for (const m of missing) {
    const t = byTeacher.get(m.teacherId) ?? { teacherId: m.teacherId, teacher: m.teacher, count: 0, lessons: [] };
    t.count++;
    t.lessons.push(m);
    byTeacher.set(m.teacherId, t);
  }

  const flagged = [...byId.values()]
    .filter((s) => s.reasons.length)
    .sort((a, b) => b.reasons.length - a.reasons.length || a.classroom.localeCompare(b.classroom, "tr", { numeric: true }) || a.name.localeCompare(b.name, "tr"));
  return { students: flagged, quiet, plans, entries: [...byTeacher.values()].sort((a, b) => b.count - a.count), scopeSize: students.length };
}

/**
 * Sınıfların karşılaştırması (son 30 gün): devam, ödev, değerlendirme ortalaması, geride plan.
 * `trim`: sözlü / yazılı ortalamasında uç değerler her değerlendirmenin kendi içinde ayrılır.
 */
export async function classComparison(ownerId: string, today: string, classIds: string[] | null, trim = false) {
  const active = await activeAcademicYear(ownerId);
  const academicYearId = active?.id ?? null;
  const from = addDays(today, -30);
  const classes = await prisma.classroom.findMany({
    where: { ownerId, archivedAt: null, academicYearId, ...(classIds ? { id: { in: classIds } } : {}) },
    include: { mentor: { select: { name: true } }, _count: { select: { students: true, members: true } } },
  });
  const ids = classes.map((c) => c.id);
  // Sınıf başına üç sorgu yerine üç toplu sorgu; sınıfa göre bellekte ayrılır
  const [plans, attRows, hwRows, scRows] = await Promise.all([
    planOverview(ownerId, active?.year ?? schoolYearOf(today), today),
    prisma.attendance.findMany({
      where: { session: { classroomId: { in: ids }, date: { gte: from, lt: today } } },
      select: { status: true, session: { select: { classroomId: true } } },
    }),
    prisma.homeworkStatus.findMany({
      where: { homework: { classroomId: { in: ids }, dueDate: { gte: startOfDay(from), lt: startOfDay(today) } } },
      select: { status: true, homework: { select: { classroomId: true } } },
    }),
    prisma.assessmentScore.findMany({
      where: { absent: false, percent: { not: null }, assessment: { date: { gte: from }, course: { classroomId: { in: ids } } } },
      select: { id: true, percent: true, assessmentId: true, assessment: { select: { course: { select: { classroomId: true } } } } },
    }),
  ]);
  const countBy = (list: { status: string; classroomId: string }[]) => {
    const m = new Map<string, { status: string; _count: number }[]>();
    for (const x of list) {
      const l = m.get(x.classroomId) ?? [];
      const e = l.find((y) => y.status === x.status);
      if (e) e._count++;
      else l.push({ status: x.status, _count: 1 });
      m.set(x.classroomId, l);
    }
    return m;
  };
  const attBy = countBy(attRows.map((a) => ({ status: a.status, classroomId: a.session.classroomId })));
  const hwBy = countBy(hwRows.map((h) => ({ status: h.status, classroomId: h.homework.classroomId })));
  const scBy = groupBy(
    withPercent(scRows).map(({ assessment, ...x }) => ({ ...x, classroomId: assessment.course.classroomId })),
    (x) => x.classroomId,
  );
  const rows = [];
  for (const c of classes) {
    const att = attBy.get(c.id) ?? [];
    const hw = hwBy.get(c.id) ?? [];
    const sc = scBy.get(c.id) ?? [];
    const n = (l: { status: string; _count: number }[], k: string) => l.find((x) => x.status === k)?._count ?? 0;
    const attTotal = att.reduce((a, x) => a + x._count, 0);
    const hwDue = n(hw, "DONE") + n(hw, "PARTIAL") + n(hw, "NOT_DONE");
    const marks = trim ? outlierMarks(groupBy(sc, (x) => x.assessmentId).values(), (x) => x.percent, (x) => x.id) : new Map<string, "low" | "high">();
    const kept = sc.filter((x) => !marks.has(x.id));
    rows.push({
      id: c.id,
      name: c.name,
      mentor: c.mentor?.name ?? null,
      students: c._count.students + c._count.members,
      attendance: attTotal ? ((n(att, "PRESENT") + n(att, "LATE")) / attTotal) * 100 : null,
      homework: hwDue ? ((n(hw, "DONE") + n(hw, "PARTIAL") * 0.5) / hwDue) * 100 : null,
      assessAvg: meanOf(kept.map((x) => x.percent)),
      assessCount: sc.length,
      removed: marks.size,
      behind: plans.filter((p) => p.classroomId === c.id && p.plan && p.plan.progress.behindWeeks > 0).length,
    });
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name, "tr", { numeric: true }));
}

/**
 * Ders analizi: aynı adlı dersin sınıflar arası durumu (son 60 gün). Kriter adına göre ortalamalar
 * birleştirilir; en zayıf kriter öne çıkar. Plan ilerlemesi de yanında.
 */
export async function courseAnalysis(ownerId: string, today: string, classIds: string[] | null, trim = false) {
  const active = await activeAcademicYear(ownerId);
  const academicYearId = active?.id ?? null;
  const from = addDays(today, -60);
  const [courses, plans] = await Promise.all([
    prisma.course.findMany({
      where: { ownerId, archivedAt: null, classroom: { archivedAt: null, academicYearId }, kind: { not: "STUDY" }, ...(classIds ? { classroomId: { in: classIds } } : {}) },
      include: {
        classroom: { select: { name: true } },
        teacher: { select: { name: true } },
        assessments: { where: { date: { gte: from } }, include: { scores: { where: { absent: false }, select: { id: true, scores: true, percent: true } } } },
      },
    }),
    planOverview(ownerId, active?.year ?? schoolYearOf(today), today),
  ]);
  type Row = {
    courseId: string; classroomId: string; classroom: string; teacher: string | null; external: boolean; count: number; avg: number | null; removed: number;
    weakest: { name: string; avg: number } | null; plan: { id: string; rate: number; behindWeeks: number } | null;
  };
  const groups = new Map<string, { name: string; kind: string; rows: Row[]; crit: Map<string, { sum: number; n: number }> }>();
  for (const c of courses) {
    const g = groups.get(c.name) ?? { name: c.name, kind: c.kind, rows: [] as Row[], crit: new Map<string, { sum: number; n: number }>() };
    const percents: number[] = [];
    const crit = new Map<string, { sum: number; n: number }>();
    // Uç değerler (düğme açıkken) her değerlendirmenin kendi içinde; hem ortalamadan hem kriterlerden ayrılır
    const marks = trim
      ? outlierMarks(c.assessments.map((a) => withPercent(a.scores)), (s) => s.percent, (s) => s.id)
      : new Map<string, "low" | "high">();
    for (const a of c.assessments) {
      const cr = parseCriteria(a.criteria);
      for (const s of a.scores) {
        if (marks.has(s.id)) continue;
        if (s.percent !== null) percents.push(s.percent);
        const v = JSON.parse(s.scores) as number[];
        cr.forEach((k, i) => {
          if (typeof v[i] !== "number") return;
          for (const m of [crit, g.crit]) {
            const x = m.get(k.name) ?? { sum: 0, n: 0 };
            x.sum += (v[i] / k.max) * 100;
            x.n++;
            m.set(k.name, x);
          }
        });
      }
    }
    const plan = plans.find((p) => p.classroomId === c.classroomId && p.subject === c.name)?.plan ?? null;
    const weakest = [...crit].map(([name, x]) => ({ name, avg: x.sum / x.n })).sort((a, b) => a.avg - b.avg)[0] ?? null;
    g.rows.push({
      courseId: c.id, classroomId: c.classroomId, classroom: c.classroom.name, teacher: c.teacher?.name ?? null, external: c.external,
      count: c.assessments.length, avg: percents.length ? percents.reduce((a, b) => a + b, 0) / percents.length : null, removed: marks.size,
      weakest, plan: plan ? { id: plan.id, rate: plan.progress.rate, behindWeeks: plan.progress.behindWeeks } : null,
    });
    groups.set(c.name, g);
  }
  return [...groups.values()]
    .map((g) => ({
      name: g.name,
      kind: g.kind,
      criteria: [...g.crit].map(([name, x]) => ({ name, avg: x.sum / x.n })).sort((a, b) => a.avg - b.avg),
      rows: g.rows.sort((a, b) => a.classroom.localeCompare(b.classroom, "tr", { numeric: true })),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

/**
 * Öğretmen etkinliği (son 14 gün): ders sayısı, yoklaması alınan, işaretlenen konu, açılan değerlendirme,
 * son giriş. Sıralama değil, etkinlik takibi: ada göre sıralıdır.
 */
export async function teacherActivity(ownerId: string, today: string) {
  const active = await activeAcademicYear(ownerId);
  const academicYearId = active?.id ?? null;
  const days = 14;
  const from = addDays(today, -days);
  const teachers = await prisma.teacher.findMany({ where: { ownerId, archivedAt: null }, select: { id: true, name: true, role: true } });
  const lessons = new Map<string, { total: number; taken: number }>();
  const [byDay, holidays] = await Promise.all([lessonsBetween(ownerId, from, addDays(today, -1)), holidaysBetween(ownerId, from, addDays(today, -1))]);
  for (const [d, ls] of byDay) {
    const dayHolidays = holidays.onDay(d);
    for (const l of ls) {
      if (!l.taken && dayHolidays.some((h) => !h.classroomId || h.classroomId === l.classroomId)) continue;
      const x = lessons.get(l.teacherId) ?? { total: 0, taken: 0 };
      x.total++;
      if (l.taken) x.taken++;
      lessons.set(l.teacherId, x);
    }
  }
  const [assess, sessions, slots, plans] = await Promise.all([
    prisma.assessment.groupBy({ by: ["teacherId"], where: { ownerId, date: { gte: from } }, _count: true, _max: { date: true } }),
    prisma.lessonSession.groupBy({ by: ["teacherId"], where: { ownerId, date: { gte: from, lt: today }, attendances: { some: {} } }, _max: { date: true } }),
    prisma.scheduleSlot.findMany({ where: { ownerId, classroom: { academicYearId, archivedAt: null } }, select: { teacherId: true, classroomId: true, subject: true } }),
    prisma.lessonPlan.findMany({ where: { ownerId, year: active?.year ?? schoolYearOf(today) }, select: { classroomId: true, subject: true, items: { select: { doneDate: true } } } }),
  ]);
  return teachers
    .map((t) => {
      const mine = new Set(slots.filter((s) => s.teacherId === t.id).map((s) => `${s.classroomId}|${s.subject}`));
      const myPlans = plans.filter((p) => mine.has(`${p.classroomId}|${p.subject}`));
      const topics = myPlans.reduce((a, p) => a + p.items.filter((i) => i.doneDate && i.doneDate >= from && i.doneDate < today).length, 0);
      const l = lessons.get(t.id) ?? { total: 0, taken: 0 };
      const a = assess.find((x) => x.teacherId === t.id);
      const lastDates = [a?._max.date, sessions.find((x) => x.teacherId === t.id)?._max.date].filter(Boolean) as string[];
      return {
        id: t.id, name: t.name, role: t.role, lessons: l.total, taken: l.taken,
        plans: myPlans.length, topics, assessments: a?._count ?? 0,
        lastEntry: lastDates.sort().at(-1) ?? null,
      };
    })
    .filter((t) => t.lessons || t.assessments || t.role === "MENTOR")
    .sort((a, b) => a.name.localeCompare(b.name, "tr"));
}
