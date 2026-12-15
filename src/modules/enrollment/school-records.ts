/**
 * Okul kayıtları (örgün lise ve ortaokul): okul not çizelgesi ve okul devamsızlığı için saf kurallar (istemci ve sunucu).
 * Kurum türleri planı, 4c kararları: dönemde her okul dersine 2 yazılı + 2 performans notu; dönem puanı girilen notların
 * ortalaması, yıl sonu ortalaması dönem puanlarının ortalaması. Ortaöğretim yönetmeliğinde ders geçme puanı 50.
 */

export const GRADE_FIELDS = ["exam1", "exam2", "perf1", "perf2"] as const;
export type GradeField = (typeof GRADE_FIELDS)[number];
export const GRADE_LABELS: Record<GradeField, string> = { exam1: "1. yazılı", exam2: "2. yazılı", perf1: "1. performans", perf2: "2. performans" };
export const GRADE_SHORT: Record<GradeField, string> = { exam1: "Y1", exam2: "Y2", perf1: "P1", perf2: "P2" };
export type Grades = Partial<Record<GradeField, number | null>>;

/** Okulda dersten geçme puanı (yıl sonu ortalaması); altı zayıf sayılır. */
export const SCHOOL_PASS_SCORE = 50;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Dönem puanı: girilen yazılı ve performans notlarının ortalaması (iki ondalık). Not yoksa null. */
export function termScore(g: Grades | null | undefined) {
  if (!g) return null;
  const values = GRADE_FIELDS.map((f) => g[f]).filter((v): v is number => typeof v === "number");
  return values.length ? round2(values.reduce((a, b) => a + b, 0) / values.length) : null;
}

/** Yıl sonu ortalaması: dönem puanlarının ortalaması (puanı olmayan dönem sayılmaz). */
export function yearScore(termScores: (number | null)[]) {
  const values = termScores.filter((v): v is number => v !== null);
  return values.length ? round2(values.reduce((a, b) => a + b, 0) / values.length) : null;
}

/** "Notu düşen" eşiği: aynı derste son girilen not öncekinden bu kadar puan ya da daha fazla düşükse. */
export const GRADE_DROP = 15;

/** `from` önceki notun, `to` düşen notun adı ("1. yazılı", "2. dönem puanı"). */
export type GradeDrop = { from: string; to: string; before: number; after: number };

/**
 * Bir dersin not düşüşleri (kurum türleri planı, 3.2: Özet'te "notu düşen öğrenciler"). Notu olan son döneme bakılır:
 * 2. yazılı 1. yazılıdan, 2. performans 1. performanstan ve bu dönemin puanı önceki dönemin puanından `threshold`
 * ya da daha fazla düşükse birer kayıt döner. `terms` yılın dönem sırasıyla verilir.
 */
export function gradeDrops(terms: { name: string; grades: Grades | null | undefined }[], threshold = GRADE_DROP): GradeDrop[] {
  const hasGrade = (g: Grades | null | undefined) => termScore(g) !== null;
  let last = -1;
  terms.forEach((t, i) => {
    if (hasGrade(t.grades)) last = i;
  });
  if (last < 0) return [];
  const g = terms[last].grades ?? {};
  const drops: GradeDrop[] = [];
  const pair = (from: GradeField, to: GradeField) => {
    const before = g[from];
    const after = g[to];
    if (typeof before === "number" && typeof after === "number" && before - after >= threshold) {
      drops.push({ from: GRADE_LABELS[from], to: GRADE_LABELS[to], before, after });
    }
  };
  pair("exam1", "exam2");
  pair("perf1", "perf2");
  if (last > 0) {
    const before = termScore(terms[last - 1].grades);
    const after = termScore(g);
    if (before !== null && after !== null && before - after >= threshold) {
      drops.push({ from: `${terms[last - 1].name} puanı`, to: `${terms[last].name} puanı`, before, after });
    }
  }
  return drops;
}

/** Puanı gösterir: tam sayı ya da en çok iki ondalık, Türkçe ondalık ayracıyla; yoksa "—". */
export const formatSchoolScore = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : n.toLocaleString("tr-TR", { maximumFractionDigits: 2 });

/** Hücredeki not: boş → undefined (atlanır), 0–100 sayı → not (iki ondalık), aksi NaN. */
export function parseSchoolScore(cell: unknown): number | undefined {
  const text = String(cell ?? "").trim();
  if (!text) return undefined;
  const n = Number(text.replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > 100) return NaN;
  return round2(n);
}

/** Hücredeki gün sayısı: boş → undefined, 0–365 arası (yarım gün olabilir) → gün, aksi NaN. */
export function parseAbsenceDays(cell: unknown): number | undefined {
  const text = String(cell ?? "").trim();
  if (!text) return undefined;
  const n = Number(text.replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > 365 || Math.round(n * 2) !== n * 2) return NaN;
  return n;
}

/** Excel şablonları: okul notları ve okul devamsızlığı. */
export const SCHOOL_GRADE_SHEET = "Okul Notları";
export const SCHOOL_GRADE_HEADERS = {
  studentNo: "Öğrenci No", studentName: "Ad Soyad", subject: "Ders",
  exam1: "1. Yazılı", exam2: "2. Yazılı", perf1: "1. Performans", perf2: "2. Performans",
} as const;
export const SCHOOL_ABSENCE_SHEET = "Okul Devamsızlığı";
export const SCHOOL_ABSENCE_HEADERS = { studentNo: "Öğrenci No", studentName: "Ad Soyad", excused: "Özürlü", unexcused: "Özürsüz" } as const;

/**
 * Okul devamsızlık sınırı (birim ayarı, yıl boyunca toplam gün). Varsayılan özürsüz 10, toplam 30; sınıra 2 gün ve daha
 * az kalınca "yaklaşıyor" uyarısı. Kurum yönetmelik değişince ayardan günceller.
 */
export type AbsenceLimits = { unexcused: number; total: number; warnWithin: number };
export const ABSENCE_LIMIT_DEFAULTS: AbsenceLimits = { unexcused: 10, total: 30, warnWithin: 2 };

/** Saklanan ayarı okur; eksik ya da bozuk alan varsayılana döner. */
export function normalizeAbsenceLimits(raw: unknown): AbsenceLimits {
  const v = (raw ?? {}) as Partial<Record<keyof AbsenceLimits, unknown>>;
  const num = (x: unknown, min: number, max: number, fallback: number) =>
    (typeof x === "number" && Number.isFinite(x) && x >= min && x <= max ? x : fallback);
  return {
    unexcused: num(v.unexcused, 1, 365, ABSENCE_LIMIT_DEFAULTS.unexcused),
    total: num(v.total, 1, 365, ABSENCE_LIMIT_DEFAULTS.total),
    warnWithin: num(v.warnWithin, 0, 30, ABSENCE_LIMIT_DEFAULTS.warnWithin),
  };
}

export type AbsenceStatus = "over" | "near" | "ok";
export const ABSENCE_STATUS: Record<AbsenceStatus, string> = { over: "Sınırı aştı", near: "Sınıra yaklaşıyor", ok: "" };

/**
 * Yıllık devamsızlığın durumu: özürsüz ya da toplam sınıra ulaştıysa "over" (sınıra eşit gün henüz aşma sayılmaz:
 * sınır "en fazla" gündür, üstü aşmadır), sınıra `warnWithin` gün ya da daha az kaldıysa "near".
 */
export function absenceStatus(a: { excused: number; unexcused: number }, limits: AbsenceLimits): AbsenceStatus {
  const total = a.excused + a.unexcused;
  if (a.unexcused > limits.unexcused || total > limits.total) return "over";
  if (a.unexcused > 0 && limits.unexcused - a.unexcused <= limits.warnWithin) return "near";
  if (total > 0 && limits.total - total <= limits.warnWithin) return "near";
  return "ok";
}

/**
 * Kalma ve sorumluluk riski (yıl sonu ortalamasına göre): geçme puanının altındaki ders zayıftır; 1–3 zayıf ders
 * sorumluluk, 4 ve üstü sınıf tekrarı riskidir.
 */
export type SchoolRisk = "repeat" | "responsible" | "none";
export const SCHOOL_RISK: Record<SchoolRisk, string> = { repeat: "Sınıf tekrarı riski", responsible: "Sorumlu geçme riski", none: "" };
export const REPEAT_WEAK_COUNT = 4;
export const schoolRisk = (weakCount: number): SchoolRisk =>
  (weakCount >= REPEAT_WEAK_COUNT ? "repeat" : weakCount > 0 ? "responsible" : "none");
