/**
 * Resmî dönem sınavı (AÖL) sonuçları: saf kurallar (istemci ve sunucu için güvenli).
 * Geçme puanı mevzuattır (Açık Öğretim Kurumları Yönetmeliği, 22 Ekim 2024: 100 üzerinden 50); birim ayarı değildir.
 */

export const OFFICIAL_PASS_SCORE = 50;

export const OFFICIAL_RESULT_SHEET = "Resmî Sonuçlar";
export const OFFICIAL_RESULT_HEADERS = {
  studentNo: "Öğrenci No",
  studentName: "Ad Soyad",
  code: "Ders Kodu",
  subjectName: "Ders Adı",
  score: "Puan",
} as const;

export const OFFICIAL_OUTCOMES = ["passed", "failed", "absent", "missing"] as const;
export type OfficialOutcome = (typeof OFFICIAL_OUTCOMES)[number];
export const OFFICIAL_OUTCOME_LABELS: Record<OfficialOutcome, string> = {
  passed: "Geçti",
  failed: "Kaldı",
  absent: "Girmedi",
  missing: "Sonuç yok",
};

/** Kayıt yoksa (undefined) "missing", puan boşsa (null) "absent". */
export function officialOutcome(score: number | null | undefined): OfficialOutcome {
  if (score === undefined) return "missing";
  if (score === null) return "absent";
  return score >= OFFICIAL_PASS_SCORE ? "passed" : "failed";
}

/**
 * Excel'deki puan hücresi: boş → satır atlanır (undefined), "G" / "Girmedi" → girmedi (null),
 * 0–100 tam sayı → puan; başka her şey geçersiz (NaN). Virgüllü puan ("67,5") yuvarlanır.
 */
export function parseOfficialScore(cell: unknown): number | null | undefined {
  const text = String(cell ?? "").trim();
  if (!text) return undefined;
  if (/^(g|g[iı]rmed[iı]|-)$/.test(text.toLocaleLowerCase("tr"))) return null;
  const n = Number(text.replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > 100) return NaN;
  return Math.round(n);
}

export function formatOfficialScore(score: number | null | undefined) {
  return score === undefined ? "—" : score === null ? "Girmedi" : String(score);
}

/** Önceki kredi aktarımı (açık lise): öğrencinin bizden önce kazandığı toplam kredi. */
export const PRIOR_CREDIT_SHEET = "Önceki Krediler";
export const PRIOR_CREDIT_HEADERS = { studentNo: "Öğrenci No", studentName: "Ad Soyad", credit: "Önceki Kredi" } as const;
export const PRIOR_CREDIT_MAX = 400;
