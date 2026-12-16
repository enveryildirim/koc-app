/**
 * Devre karnesi ve seviye geçiş önerisi: saf kurallar (istemci ve sunucu için güvenli). Dahili ders paketi
 * (kurum türleri planı, 4b kararları): öneri devam, şifâhî ortalaması ve ezberden eşiklerle hesaplanır; kararı etüt
 * mesulü verir.
 */

/** Adab (davranış) notu: hoca dört basamaktan birini seçer. */
export const CONDUCT = { VERY_GOOD: "Çok iyi", GOOD: "İyi", FAIR: "Orta", POOR: "Geliştirilmeli" } as const;
export type Conduct = keyof typeof CONDUCT;
export const CONDUCT_KEYS = Object.keys(CONDUCT) as Conduct[];

/** Puanların ortalaması (0–100, bir ondalık); gelmediği ya da puanı olmayan kayıt sayılmaz. Kayıt yoksa null. */
export function percentAverage(list: { percent: number | null; absent?: boolean }[]) {
  const values = list.filter((s) => !s.absent && s.percent !== null).map((s) => s.percent as number);
  return values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null;
}

/**
 * Ezber özeti: dönemde teslimi olan parçalar. Oran, teslim günü geçmiş ve işaretlenmiş (verdi / eksik / veremedi)
 * parçalarda "verdi"nin payıdır; dinlenmemiş ve teslimi gelmemiş parça orana girmez (ödev oranındaki "Bekliyor" gibi).
 * Geciken: teslimi geçmiş, eksik ya da veremedi.
 */
export function memorizationSummary(parts: { status: string; due: string }[], today: string) {
  const due = parts.filter((p) => p.due < today && p.status !== "PENDING");
  const count = (status: string) => parts.filter((p) => p.status === status).length;
  return {
    total: parts.length,
    done: count("DONE"),
    partial: count("PARTIAL"),
    notDone: count("NOT_DONE"),
    debts: due.filter((p) => p.status === "PARTIAL" || p.status === "NOT_DONE").length,
    rate: due.length ? Math.round((due.filter((p) => p.status === "DONE").length / due.length) * 100) : null,
  };
}

export type PromotionThresholds = { minAttendance: number; minOral: number; minMemorization: number };
/** Varsayılan eşikler: devam %80, şifâhî ortalaması 60, ezber %70. Birim ayarıdır. */
export const PROMOTION_DEFAULTS: PromotionThresholds = { minAttendance: 80, minOral: 60, minMemorization: 70 };

export function normalizePromotion(raw: unknown): PromotionThresholds {
  if (!raw || typeof raw !== "object") return PROMOTION_DEFAULTS;
  const r = raw as Record<string, unknown>;
  const ok = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 100;
  return ok(r.minAttendance) && ok(r.minOral) && ok(r.minMemorization)
    ? { minAttendance: r.minAttendance, minOral: r.minOral, minMemorization: r.minMemorization }
    : PROMOTION_DEFAULTS;
}

export type PromotionMetrics = { attendance: number | null; oral: number | null; memorization: number | null };

/**
 * Geçiş önerisi: verisi olan her ölçüt eşikle karşılaştırılır; biri altındaysa "REPEAT" ve nedenleri, hepsi tutuyorsa
 * "PASS". Hiç veri yoksa öneri yapılmaz ("").
 */
export function promotionSuggestion(m: PromotionMetrics, t: PromotionThresholds) {
  const reasons: string[] = [];
  if (m.attendance !== null && m.attendance < t.minAttendance) reasons.push(`Devam %${m.attendance} (en az %${t.minAttendance})`);
  if (m.oral !== null && m.oral < t.minOral) reasons.push(`Şifâhî ${m.oral} (en az ${t.minOral})`);
  if (m.memorization !== null && m.memorization < t.minMemorization) reasons.push(`Ezber %${m.memorization} (en az %${t.minMemorization})`);
  const any = m.attendance !== null || m.oral !== null || m.memorization !== null;
  return { suggestion: (!any ? "" : reasons.length ? "REPEAT" : "PASS") as "" | "PASS" | "REPEAT", reasons };
}
