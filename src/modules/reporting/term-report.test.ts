import { describe, expect, it } from "vitest";
import { memorizationSummary, normalizePromotion, percentAverage, PROMOTION_DEFAULTS, promotionSuggestion } from "./term-report";

describe("devre karnesi kuralları", () => {
  it("ortalama gelmeyeni ve puansızı saymaz; kayıt yoksa null", () => {
    expect(percentAverage([{ percent: 80 }, { percent: 65 }, { percent: null, absent: true }, { percent: 10, absent: true }])).toBe(72.5);
    expect(percentAverage([])).toBeNull();
  });

  it("ezber oranı teslimi geçen, işaretlenmiş parçalardan; dinlenmemiş ve gelecek parça orana girmez", () => {
    const s = memorizationSummary([
      { status: "DONE", due: "2026-12-01" },
      { status: "PENDING", due: "2026-12-05" },
      { status: "NOT_DONE", due: "2026-12-08" },
      { status: "PARTIAL", due: "2026-12-20" },
    ], "2026-12-15");
    expect(s).toEqual({ total: 4, done: 1, partial: 1, notDone: 1, debts: 1, rate: 50 });
  });
});

describe("seviye geçiş önerisi", () => {
  const t = PROMOTION_DEFAULTS;
  it("bütün ölçütler eşikteyse geçer, biri altındaysa nedeniyle kalır", () => {
    expect(promotionSuggestion({ attendance: 80, oral: 60, memorization: 70 }, t)).toEqual({ suggestion: "PASS", reasons: [] });
    expect(promotionSuggestion({ attendance: 75, oral: 90, memorization: null }, t)).toEqual({ suggestion: "REPEAT", reasons: ["Devam %75 (en az %80)"] });
  });

  it("verisi olmayan ölçüt katılmaz; hiç veri yoksa öneri yok", () => {
    expect(promotionSuggestion({ attendance: null, oral: 70, memorization: null }, t).suggestion).toBe("PASS");
    expect(promotionSuggestion({ attendance: null, oral: null, memorization: null }, t).suggestion).toBe("");
  });

  it("bozuk ayar varsayılana döner", () => {
    expect(normalizePromotion({ minAttendance: 90, minOral: 50, minMemorization: 60 })).toEqual({ minAttendance: 90, minOral: 50, minMemorization: 60 });
    expect(normalizePromotion({ minAttendance: 150, minOral: 50, minMemorization: 60 })).toEqual(PROMOTION_DEFAULTS);
    expect(normalizePromotion(null)).toEqual(PROMOTION_DEFAULTS);
  });
});
