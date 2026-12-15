import { officialOutcome, type OfficialOutcome } from "@/modules/enrollment";

/**
 * Açık lise hazırlık matrisi: öğrencinin bu dönem aldığı her dersteki son dönem denemesi puanı, eşiklere göre durum.
 * Saf kurallar (istemci ve sunucu için güvenli). Eşikler birim ayarıdır (kurum türleri planı, 4a kararları).
 */

/** `ready` ve üstü hazır, `pass` ile `ready` arası sınırda, `pass` altı hazır değil. `pass`: AÖL geçme puanı. */
export type ReadinessThresholds = { ready: number; pass: number };
export const READINESS_DEFAULTS: ReadinessThresholds = { ready: 60, pass: 50 };

export const READINESS_STATUSES = ["notReady", "borderline", "ready", "untested"] as const;
export type ReadinessStatus = (typeof READINESS_STATUSES)[number];

export const READINESS_LABELS: Record<ReadinessStatus, string> = {
  ready: "Hazır",
  borderline: "Sınırda",
  notReady: "Hazır değil",
  untested: "Deneme yok",
};

/** Puanın durumu; deneme puanı yoksa "untested". */
export function readinessStatus(score: number | null | undefined, t: ReadinessThresholds): ReadinessStatus {
  if (score === null || score === undefined) return "untested";
  if (score >= t.ready) return "ready";
  return score >= t.pass ? "borderline" : "notReady";
}

/** Bozuk ya da eksik ayar varsayılana döner (okuma gevşek). */
export function normalizeReadiness(raw: unknown): ReadinessThresholds {
  if (!raw || typeof raw !== "object") return READINESS_DEFAULTS;
  const { ready, pass } = raw as Record<string, unknown>;
  const ok = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 100;
  return ok(ready) && ok(pass) && pass < ready ? { ready, pass } : READINESS_DEFAULTS;
}

export type ReadinessCounts = Record<ReadinessStatus, number>;
export const emptyCounts = (): ReadinessCounts => ({ ready: 0, borderline: 0, notReady: 0, untested: 0 });

type MatrixStudent = { name: string; studentNo: string; courses: { subjectId: string; status: ReadinessStatus }[]; counts: ReadinessCounts };

/**
 * Hazırlık sayfasının öğrenci listesi: ders seçiliyse o dersi alanlar, durum seçiliyse (ders seçiliyse o derste,
 * değilse herhangi bir derste) o durumdakiler, arama ad ya da numarada. Sıra: hazır olmayan dersi çok olan önce,
 * sonra sınırda, sonra ad.
 */
export function filterReadinessStudents<S extends MatrixStudent>(students: S[], { subjectId, status, q }: { subjectId?: string; status?: ReadinessStatus; q?: string }) {
  const needle = q?.trim().toLocaleLowerCase("tr");
  return students
    .filter((s) => {
      const courses = subjectId ? s.courses.filter((c) => c.subjectId === subjectId) : s.courses;
      if (!courses.length) return false;
      if (status && !courses.some((c) => c.status === status)) return false;
      return !needle || s.name.toLocaleLowerCase("tr").includes(needle) || s.studentNo.includes(needle);
    })
    .sort((a, b) => b.counts.notReady - a.counts.notReady || b.counts.borderline - a.counts.borderline || a.name.localeCompare(b.name, "tr"));
}

export function isReadinessStatus(value: unknown): value is ReadinessStatus {
  return typeof value === "string" && (READINESS_STATUSES as readonly string[]).includes(value);
}

type ComparedCourse = { subjectId: string; status: ReadinessStatus; score: number | null; official?: number | null };
export type OutcomeCounts = Record<OfficialOutcome, number>;
const emptyOutcomes = (): OutcomeCounts => ({ passed: 0, failed: 0, absent: 0, missing: 0 });

/**
 * Deneme ile resmî sınavın karşılaştırması: hazırlık durumu × resmî sonuç tablosu, ders bazında sonuç sayıları ve
 * ortalamalar. Ortalamalar yalnızca sınava giren (puanı olan) öğrenci–derslerden; deneme ortalaması aynı çiftlerden.
 */
export function officialComparison(students: { courses: ComparedCourse[] }[]) {
  const matrix = Object.fromEntries(READINESS_STATUSES.map((s) => [s, emptyOutcomes()])) as Record<ReadinessStatus, OutcomeCounts>;
  const totals = emptyOutcomes();
  const subjects = new Map<string, { counts: OutcomeCounts; officialSum: number; examSum: number; paired: number; sat: number }>();
  for (const student of students) {
    for (const c of student.courses) {
      const outcome = officialOutcome(c.official);
      matrix[c.status][outcome]++;
      totals[outcome]++;
      const stat = subjects.get(c.subjectId) ?? { counts: emptyOutcomes(), officialSum: 0, examSum: 0, paired: 0, sat: 0 };
      stat.counts[outcome]++;
      if (typeof c.official === "number") {
        stat.sat++;
        stat.officialSum += c.official;
        if (c.score !== null) {
          stat.paired++;
          stat.examSum += c.score;
        }
      }
      subjects.set(c.subjectId, stat);
    }
  }
  const round = (n: number) => Math.round(n * 10) / 10;
  return {
    matrix, totals, entered: totals.passed + totals.failed + totals.absent,
    subjects: new Map([...subjects].map(([id, s]) => [id, {
      counts: s.counts,
      official: s.sat ? round(s.officialSum / s.sat) : null,
      exam: s.paired ? round(s.examSum / s.paired) : null,
    }])),
  };
}

