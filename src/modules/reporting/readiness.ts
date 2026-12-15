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
