/**
 * Başarı Skoru — veri katmanı (sunucu).
 * `scoreSignals` bir tarih itibarıyla öğrenci başına ham ölçümleri toplar; skor ve açıklamalar
 * `../score.ts` içindeki saf fonksiyonlarla hesaplanır. Trend, aynı hesabın 4 hafta öncesi için
 * tekrarıdır; anlık görüntü tablosu tutulmaz.
 */
import { prisma } from "@/shared/db";
import { REPORTED_EXAM } from "@/modules/exams/server";
import { addDays, endOfDay, startOfDay, ymd } from "@/shared/date";
import { comparableExams, EXAM_TYPES, parseSections, questionRange, totalQuestions } from "@/modules/exams";
import { mainClassroomsByDate } from "@/modules/enrollment/server";
import { field, parse, z } from "@/shared/validation";
import {
  DIM_KEYS,
  normalizeScoreSettings,
  SCORE_RULES,
  scoreStudent,
  type ScoreLevel,
  type ScoreDim,
  type ScoreSettings,
  type ScoreSignals,
} from "../score";

const SETTING_KEY = "score";

const weight = field.int(0, 100, "Ağırlıklar 0–100 arasında olmalı.");

/** Kaydedilecek ayarlar (okuma yolu gevşektir: normalizeScoreSettings). `null` / yok = varsayılana dön. */
const ScoreSettingsInput = z.object({
  settings: z
    .object({
      weights: z.object(Object.fromEntries(DIM_KEYS.map((k) => [k, weight]))).transform((w) => w as Record<ScoreDim, number>),
      good: field.int(1, 100, "“İyi” eşiği 1–100 arasında olmalı."),
      watch: field.int(0, 99, "“İzlenmeli” eşiği 0–99 arasında olmalı."),
    })
    .refine((s) => s.watch < s.good, "“İzlenmeli” eşiği “İyi” eşiğinden küçük olmalı.")
    .refine((s) => DIM_KEYS.some((k) => s.weights[k] > 0), "En az bir boyutun ağırlığı 0'dan büyük olmalı.")
    .nullish(),
});

export async function scoreSettings(ownerId: string): Promise<ScoreSettings> {
  const row = await prisma.setting.findUnique({ where: { ownerId_key: { ownerId, key: SETTING_KEY } } });
  let raw: unknown = null;
  try {
    raw = row ? JSON.parse(row.value) : null;
  } catch {
    raw = null;
  }
  return normalizeScoreSettings(raw);
}

/** Ayarları doğrulayıp kaydeder. Gövde: { settings } ya da { settings: null } (varsayılana dön). */
export async function saveScoreSettings(ownerId: string, input: unknown): Promise<ScoreSettings> {
  const { settings: value } = parse(ScoreSettingsInput, input);
  if (!value) {
    await prisma.setting.deleteMany({ where: { ownerId, key: SETTING_KEY } });
    return normalizeScoreSettings(null);
  }
  await prisma.setting.upsert({
    where: { ownerId_key: { ownerId, key: SETTING_KEY } },
    create: { ownerId, key: SETTING_KEY, value: JSON.stringify(value) },
    update: { value: JSON.stringify(value) },
  });
  return value;
}

type Filter = { classroomId?: string; studentId?: string };

const endOf = (d: string) => endOfDay(d);
const startOf = (d: string) => startOfDay(d);

/** Kurum içi, sınıfı olan öğrencilerin `asOf` (YYYY-MM-DD) itibarıyla ham ölçümleri. */
export async function scoreSignals(ownerId: string, asOf: string, filter: Filter = {}) {
  const from = addDays(asOf, -SCORE_RULES.days);
  const examFrom = addDays(asOf, -SCORE_RULES.participationDays);
  const classroom = { select: { id: true, name: true, academicYearId: true } } as const;
  const [candidates, windowResults] = await Promise.all([
    prisma.student.findMany({
      where: { ownerId, external: false, id: filter.studentId },
      include: { classroom },
      orderBy: { studentNo: "asc" },
    }),
    prisma.examResult.findMany({
      where: { exam: { ownerId, ...REPORTED_EXAM, date: { gte: startOf(examFrom), lte: endOf(asOf) } }, student: { ownerId, external: false } },
      select: { examId: true, studentId: true, student: { select: { classroom } }, exam: { select: { date: true } } },
    }),
  ]);
  const examDays = new Map(windowResults.map((r) => [r.examId, ymd(r.exam.date)]));
  const historicalClass = await mainClassroomsByDate(
    ownerId, [...candidates.map((s) => s.id), ...windowResults.map((r) => r.studentId)], [asOf, ...examDays.values()],
  );
  const classOn = (id: string, current: typeof candidates[number]["classroom"], day: string) =>
    historicalClass(id, day) ?? (current && current.academicYearId === null ? current : null);
  const students = candidates.flatMap((student) => {
    const atDate = classOn(student.id, student.classroom, asOf);
    return atDate && (!filter.classroomId || atDate.id === filter.classroomId) ? [{ student, atDate }] : [];
  });
  const examClasses = new Map<string, Set<string>>();
  for (const result of windowResults) {
    const atExam = classOn(result.studentId, result.student.classroom, ymd(result.exam.date));
    if (!atExam) continue;
    const classes = examClasses.get(result.examId) ?? new Set<string>();
    classes.add(atExam.id);
    examClasses.set(result.examId, classes);
  }
  const ids = students.map(({ student }) => student.id);
  if (!ids.length) return [];
  const [results, att, hw] = await Promise.all([
    // Öğrencilerin kendi sonuçları (gelişim için geçmişin tamamı gerekir; kurumun tamamı değil)
    prisma.examResult.findMany({
      where: { studentId: { in: ids }, exam: { ownerId, ...REPORTED_EXAM, date: { lte: endOf(asOf) } } },
      select: { studentId: true, totalNet: true, score: true, exam: { select: { id: true, name: true, type: true, date: true, sections: true } } },
    }),
    prisma.attendance.groupBy({
      by: ["studentId", "status"],
      where: { studentId: { in: ids }, session: { ownerId, date: { gte: from, lte: asOf } } },
      _count: true,
    }),
    prisma.homeworkStatus.groupBy({
      by: ["studentId", "status"],
      where: { studentId: { in: ids }, homework: { ownerId, dueDate: { gte: startOf(from), lte: endOf(asOf) } } },
      _count: true,
    }),
  ]);

  const questions = new Map<string, number>();
  for (const { exam } of results) if (!questions.has(exam.id)) questions.set(exam.id, totalQuestions(parseSections(exam.sections)));
  const questionsOf = (r: (typeof results)[number]) => questions.get(r.exam.id) ?? 0;

  const byStudent = new Map<string, typeof results>();
  for (const r of results) {
    const l = byStudent.get(r.studentId);
    if (l) l.push(r);
    else byStudent.set(r.studentId, [r]);
  }
  for (const l of byStudent.values()) l.sort((a, b) => a.exam.date.getTime() - b.exam.date.getTime());

  // Yüzdelik yalnızca her öğrencinin son denemesi için gerekir: o denemelerin bütün puanları
  const lastExamIds = [...new Set([...byStudent.values()].map((l) => l[l.length - 1].exam.id))];
  const scoreRows = lastExamIds.length
    ? await prisma.examResult.findMany({ where: { examId: { in: lastExamIds } }, select: { examId: true, score: true } })
    : [];
  const scoresByExam = new Map<string, number[]>();
  for (const r of scoreRows) {
    const l = scoresByExam.get(r.examId);
    if (l) l.push(r.score);
    else scoresByExam.set(r.examId, [r.score]);
  }
  const percentile = (examId: string, score: number) => {
    const all = scoresByExam.get(examId) ?? [];
    const below = all.filter((x) => x < score).length;
    const equal = all.filter((x) => x === score).length;
    return all.length ? ((below + 0.5 * equal) / all.length) * 100 : 50;
  };
  const tally = (rows: { studentId: string; status: string; _count: number }[]) => {
    const m = new Map(rows.map((x) => [`${x.studentId}|${x.status}`, x._count]));
    return (id: string, status: string) => m.get(`${id}|${status}`) ?? 0;
  };
  const attCount = tally(att);
  const hwCount = tally(hw);

  return students.map(({ student: s, atDate }) => {
    const mine = byStudent.get(s.id) ?? [];
    const last = mine[mine.length - 1];
    // Gelişim: türü ve soru sayısı benzer denemelerin son birkaçı (24 soruluk denemenin neti 90 soruluğunkiyle kıyaslanmaz)
    const group = comparableExams(mine, (r) => ({ type: r.exam.type, questions: questionsOf(r) }));
    const compared = group.slice(-SCORE_RULES.growthExams);
    const growthType = compared[0]?.exam.type;
    const expected = new Set<string>();
    for (const [examId, day] of examDays) {
      const atExam = classOn(s.id, s.classroom, day);
      if (atExam && examClasses.get(examId)?.has(atExam.id)) expected.add(examId);
    }
    const present = attCount(s.id, "PRESENT") + attCount(s.id, "LATE");
    const absent = attCount(s.id, "ABSENT");
    const signals: ScoreSignals = {
      lastExam: last
        ? {
            name: last.exam.name,
            percentile: percentile(last.exam.id, last.score),
            participants: scoresByExam.get(last.exam.id)?.length ?? 0,
          }
        : null,
      nets: compared.map((r) => ({ name: r.exam.name, net: r.totalNet })),
      netsType: growthType ? (EXAM_TYPES[growthType]?.label ?? growthType) : "",
      netsLength: mine.some((r) => r.exam.type === growthType && !group.includes(r)) ? questionRange(compared.map(questionsOf)) : "",
      exams: { expected: expected.size, taken: mine.filter((r) => expected.has(r.exam.id)).length },
      attendance: { total: present + absent + attCount(s.id, "EXCUSED"), present, absent },
      homework: { done: hwCount(s.id, "DONE"), partial: hwCount(s.id, "PARTIAL"), notDone: hwCount(s.id, "NOT_DONE") },
    };
    return {
      student: {
        id: s.id,
        studentNo: s.studentNo,
        name: `${s.firstName} ${s.lastName}`,
        classroomId: atDate.id,
        className: atDate.name,
        parentName: s.parentName,
        parentPhone: s.parentPhone,
      },
      signals,
    };
  });
}

/**
 * Bugünkü Başarı Skorları, 4 hafta önceki skorla birlikte. Liste en düşük skordan başlar;
 * skoru hesaplanamayanlar sonda kalır (önce açıklaması olanlar).
 */
export async function successScores(ownerId: string, filter: Filter = {}) {
  const today = ymd();
  const before = addDays(today, -SCORE_RULES.trendDays);
  const [settings, now, prev] = await Promise.all([
    scoreSettings(ownerId), scoreSignals(ownerId, today, filter), scoreSignals(ownerId, before, { studentId: filter.studentId }),
  ]);
  const prevById = new Map(prev.map((p) => [p.student.id, scoreStudent(p.signals, settings)]));

  const rows = now
    .map(({ student, signals }) => {
      const s = scoreStudent(signals, settings);
      const p = prevById.get(student.id);
      const prevScore = p?.score ?? null;
      return {
        ...student,
        signals,
        ...s,
        prevScore,
        prevLevel: p?.level ?? null,
        delta: s.score !== null && prevScore !== null ? s.score - prevScore : null,
      };
    })
    .sort((a, b) => (a.score ?? 101) - (b.score ?? 101) || Number(b.reasons.length > 0) - Number(a.reasons.length > 0) || a.studentNo.localeCompare(b.studentNo));

  const scored = rows.flatMap((r) => (r.score === null ? [] : [r.score]));
  const levelCounts = { GOOD: 0, WATCH: 0, RISK: 0 } as Record<ScoreLevel, number>;
  // Seviye yalnızca skoru olanlarda vardır (levelOf)
  for (const r of rows) if (r.level !== null) levelCounts[r.level]++;
  /** Son 4 haftada risk seviyesine düşenler (önceden skoru olup risk altında olmayanlar). */
  const newlyRisk = rows.filter((r) => r.level === "RISK" && r.prevLevel !== null && r.prevLevel !== "RISK");

  return {
    settings,
    asOf: today,
    before,
    rows,
    levelCounts,
    newlyRisk,
    average: scored.length ? Math.round(scored.reduce((a, x) => a + x, 0) / scored.length) : null,
    dimKeys: DIM_KEYS,
  };
}

export type SuccessScoreRow = Awaited<ReturnType<typeof successScores>>["rows"][number];

/** Tek öğrencinin skoru (öğrenci profili). Kurum dışı ya da sınıfsız öğrencide null. */
export async function studentSuccessScore(ownerId: string, studentId: string) {
  const r = await successScores(ownerId, { studentId });
  return r.rows[0] ? { ...r.rows[0], settings: r.settings } : null;
}
