import { currentPeriodScope, officialResultsFor, periodCourseRoster } from "@/modules/enrollment/server";
import { latestPeriodScores, type LatestPeriodScore } from "@/modules/exams/server";
import { prisma } from "@/shared/db";
import { field, parse, z } from "@/shared/validation";
import { emptyCounts, normalizeReadiness, readinessStatus, READINESS_STATUSES, type ReadinessCounts, type ReadinessStatus, type ReadinessThresholds } from "../readiness";

const SETTING_KEY = "readiness";

export async function readinessSettings(ownerId: string): Promise<ReadinessThresholds> {
  const row = await prisma.setting.findUnique({ where: { ownerId_key: { ownerId, key: SETTING_KEY } } });
  try {
    return normalizeReadiness(row ? JSON.parse(row.value) : null);
  } catch {
    return normalizeReadiness(null);
  }
}

const ReadinessInput = z
  .object({
    ready: field.int(1, 100, "“Hazır” eşiği 1–100 arasında olmalı."),
    pass: field.int(0, 99, "Geçme puanı 0–99 arasında olmalı."),
  })
  .refine((t) => t.pass < t.ready, "Geçme puanı “Hazır” eşiğinden küçük olmalı.");

/** Gövde: { ready, pass }. */
export async function saveReadinessSettings(ownerId: string, input: unknown): Promise<ReadinessThresholds> {
  const value = parse(ReadinessInput, input);
  await prisma.setting.upsert({
    where: { ownerId_key: { ownerId, key: SETTING_KEY } },
    create: { ownerId, key: SETTING_KEY, value: JSON.stringify(value) },
    update: { value: JSON.stringify(value) },
  });
  return value;
}

export type ReadinessCell = {
  subjectId: string; code: string; name: string; credit: number | null;
  status: ReadinessStatus; score: number | null; previous: number | null; exam: string | null; date: Date | null;
  /** Resmî sınav puanı: null girmedi, undefined sonuç girilmedi. */
  official?: number | null;
};
export type ReadinessStudent = { id: string; name: string; studentNo: string; courses: ReadinessCell[]; counts: ReadinessCounts };
export type ReadinessSubject = {
  id: string; code: string; name: string; credit: number | null; category: string;
  students: number; counts: ReadinessCounts; average: number | null;
};

const order = (status: ReadinessStatus) => READINESS_STATUSES.indexOf(status);

/**
 * Kayıt döneminin hazırlık matrisi: her öğrencinin bu dönemki dersleri ve son dönem denemesi puanı, ders bazında
 * özet ve toplamlar. Öğrencinin dersleri en kötü durumdan başlayarak sıralanır. Dönemlik ders yoksa `scope` null.
 * `requested`: "<eğitim yılı id>:<dönem>" (verilmezse şu anki dönem).
 */
export async function readinessOverview(ownerId: string, requested?: string) {
  const [{ scope, scopes }, thresholds] = await Promise.all([currentPeriodScope(ownerId, requested), readinessSettings(ownerId)]);
  if (!scope) return { scope: null, scopes, thresholds, students: [] as ReadinessStudent[], subjects: [] as ReadinessSubject[], totals: emptyCounts() };
  const roster = await periodCourseRoster(ownerId, scope.academicYearId, scope.term);
  const [scores, official] = await Promise.all([
    latestPeriodScores(ownerId, { year: roster.year, term: scope.term }),
    officialResultsFor(ownerId, scope.academicYearId, scope.term),
  ]);
  const subjectInfo = new Map(roster.subjects.map((s) => [s.id, s]));
  const subjectStats = new Map(roster.subjects.map((s) => [s.id, { counts: emptyCounts(), students: 0, sum: 0, scored: 0 }]));
  const totals = emptyCounts();
  const students = roster.students.map((student): ReadinessStudent => {
    const mine = scores.get(student.id) ?? new Map<string, LatestPeriodScore>();
    const results = official.get(student.id);
    const counts = emptyCounts();
    const courses = student.subjectIds.flatMap((subjectId): ReadinessCell[] => {
      const subject = subjectInfo.get(subjectId);
      const stat = subjectStats.get(subjectId);
      if (!subject || !stat) return [];
      const latest = mine.get(subjectId);
      const status = readinessStatus(latest?.score, thresholds);
      counts[status]++;
      totals[status]++;
      stat.students++;
      stat.counts[status]++;
      if (latest) {
        stat.sum += latest.score;
        stat.scored++;
      }
      return [{
        subjectId, code: subject.code, name: subject.name, credit: subject.credit, status,
        score: latest?.score ?? null, previous: latest?.previous ?? null, exam: latest?.exam ?? null, date: latest?.date ?? null,
        ...(results?.has(subjectId) ? { official: results.get(subjectId) ?? null } : {}),
      }];
    });
    courses.sort((a, b) => order(a.status) - order(b.status) || (a.score ?? 101) - (b.score ?? 101) || a.name.localeCompare(b.name, "tr"));
    return { id: student.id, name: student.name, studentNo: student.studentNo, courses, counts };
  });
  const subjects = roster.subjects.map((s): ReadinessSubject => {
    const stat = subjectStats.get(s.id) ?? { counts: emptyCounts(), students: 0, sum: 0, scored: 0 };
    return {
      id: s.id, code: s.code, name: s.name, credit: s.credit, category: s.category, students: stat.students, counts: stat.counts,
      average: stat.scored ? Math.round((stat.sum / stat.scored) * 10) / 10 : null,
    };
  });
  return { scope: { ...scope, year: roster.year }, scopes, thresholds, students, subjects, totals };
}

export type ReadinessOverview = Awaited<ReturnType<typeof readinessOverview>>;
