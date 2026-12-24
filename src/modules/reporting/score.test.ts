import { describe, expect, it } from "vitest";
import { DEFAULT_SCORE_SETTINGS, dimScores, levelOf, normalizeScoreSettings, scoreStudent, slope, totalScore, type ScoreSignals } from "./score";

const empty: ScoreSignals = {
  lastExam: null,
  nets: [],
  netsType: "",
  exams: { expected: 0, taken: 0 },
  attendance: { total: 0, present: 0, absent: 0 },
  homework: { done: 0, partial: 0, notDone: 0 },
};

describe("başarı skoru", () => {
  it("slope: doğrusal regresyon eğimi", () => {
    expect(slope([10, 12, 14, 16])).toBe(2);
    expect(slope([5])).toBe(0);
  });

  it("verisi olmayan öğrencinin skoru yok", () => {
    expect(scoreStudent(empty, DEFAULT_SCORE_SETTINGS)).toMatchObject({ score: null, level: null, reasons: [] });
  });

  it("boyut puanları ölçeğe göre hesaplanır", () => {
    const d = dimScores({
      ...empty,
      lastExam: { name: "D1", percentile: 64.4, participants: 30 },
      nets: [{ name: "a", net: 40 }, { name: "b", net: 45 }], // eğim +5 → 100
      exams: { expected: 4, taken: 3 },
      attendance: { total: 20, present: 17, absent: 3 }, // %85: 70 → 0, 100 → 100 arası → 50
      homework: { done: 6, partial: 2, notDone: 2 },
    });
    expect(d).toEqual({ ACADEMIC: 64, GROWTH: 100, PARTICIPATION: 75, ATTENDANCE: 50, HOMEWORK: 70 });
  });

  it("devam %70 ve altı 0 puan; gelişim ölçek dışına taşmaz", () => {
    const d = dimScores({ ...empty, attendance: { total: 10, present: 5, absent: 5 }, nets: [{ name: "a", net: 80 }, { name: "b", net: 20 }] });
    expect(d.ATTENDANCE).toBe(0);
    expect(d.GROWTH).toBe(0);
  });

  it("verisi olmayan boyutun ağırlığı diğerlerine dağılır", () => {
    const dims = { ACADEMIC: 80, GROWTH: null, PARTICIPATION: null, ATTENDANCE: 40, HOMEWORK: null };
    // (80·30 + 40·20) / 50 = 64
    expect(totalScore(dims, DEFAULT_SCORE_SETTINGS)).toBe(64);
  });

  it("tek ölçümle skor ve risk durumu verilmez, açıklaması kalır", () => {
    const one = { ...empty, attendance: { total: 20, present: 14, absent: 6 } };
    const r = scoreStudent(one, DEFAULT_SCORE_SETTINGS);
    expect(r).toMatchObject({ score: null, level: null });
    expect(r.reasons).toHaveLength(1);
    // Kurum yalnız devama ağırlık verdiyse tek boyut yeterlidir
    const only = { ...DEFAULT_SCORE_SETTINGS, weights: { ACADEMIC: 0, GROWTH: 0, PARTICIPATION: 0, ATTENDANCE: 20, HOMEWORK: 0 } };
    expect(scoreStudent(one, only).level).toBe("RISK");
  });

  it("soru sayısı farklı deneme dışarıda kaldıysa açıklama kullanılan soru sayısını söyler", () => {
    const nets = [{ name: "a", net: 70 }, { name: "b", net: 60 }];
    const s = { ...empty, nets, netsType: "LGS", attendance: { total: 10, present: 10, absent: 0 } };
    expect(scoreStudent(s, DEFAULT_SCORE_SETTINGS).reasons).toEqual(["Son 2 LGS denemesinde net 10 düştü"]);
    expect(scoreStudent({ ...s, netsLength: "90" }, DEFAULT_SCORE_SETTINGS).reasons).toEqual(["90 soruluk son 2 LGS denemesinde net 10 düştü"]);
  });

  it.each([
    [70, "GOOD"],
    [69, "WATCH"],
    [50, "WATCH"],
    [49, "RISK"],
  ] as const)("%i puan → %s", (score, level) => {
    expect(levelOf(score, DEFAULT_SCORE_SETTINGS)).toBe(level);
  });

  it("en çok puan kaybettiren boyut gerekçe olarak öne çıkar", () => {
    const r = scoreStudent({ ...empty, lastExam: { name: "D1", percentile: 95, participants: 30 }, attendance: { total: 20, present: 14, absent: 6 } }, DEFAULT_SCORE_SETTINGS);
    expect(r.reasons.length).toBeGreaterThan(0);
    expect(r.reasons[0]).toMatch(/gel|devam/i);
  });

  it("normalizeScoreSettings: bozuk ayar varsayılana, sınırlar düzeltilir", () => {
    expect(normalizeScoreSettings(null)).toEqual(DEFAULT_SCORE_SETTINGS);
    expect(normalizeScoreSettings({ weights: { ACADEMIC: 0, GROWTH: 0, PARTICIPATION: 0, ATTENDANCE: 0, HOMEWORK: 0 } }).weights).toEqual(DEFAULT_SCORE_SETTINGS.weights);
    const s = normalizeScoreSettings({ good: 40, watch: 60, weights: { ACADEMIC: 500 } });
    expect(s.good).toBe(40);
    expect(s.watch).toBe(39); // izlenmeli eşiği iyi eşiğinin altında kalır
    expect(s.weights.ACADEMIC).toBe(100);
  });
});
