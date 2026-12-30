import { describe, expect, it } from "vitest";
import {
  DEFAULT_RATING_SCALE,
  DEFAULT_REPORT_DESIGN,
  EVALUATION_PRESETS,
  examSuccessPercent,
  groupInstitutionAverages,
  memorizationSummary,
  normalizeEvaluationForm,
  normalizePromotion,
  normalizeReportDesign,
  normalizeTermSelection,
  parseExtras,
  parseRatings,
  percentAverage,
  PROMOTION_DEFAULTS,
  promotionSuggestion,
} from "./term-report";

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

  it("deneme başarı yüzdesi ve birim ortalamaları doğru hesaplanır", () => {
    expect(examSuccessPercent(45, 120)).toBe(38);
    expect(examSuccessPercent(0, 100)).toBe(0);
    expect(examSuccessPercent(10, 0)).toBeNull();

    const agg = groupInstitutionAverages([
      { title: "TEMRİN-1", percent: 80, absent: false },
      { title: "TEMRİN-1", percent: 60, absent: false },
      { title: "TEMRİN-1", percent: null, absent: true },
      { title: "TEMRİN-2", percent: 90, absent: false },
    ]);
    expect(agg.byTitle).toEqual({ "TEMRİN-1": 70, "TEMRİN-2": 90 });
    expect(agg.overall).toBe(80);
  });

  it("değerlendirme formu, karne tasarımı ve dönem seçimi normalleştiricileri bozuk girdide fırlatmaz", () => {
    expect(normalizeEvaluationForm(null)).toEqual({ criteria: [], scale: DEFAULT_RATING_SCALE, extraFields: [] });
    const form = normalizeEvaluationForm({
      criteria: [{ id: "ok", label: "Kriter" }, { id: "ok", label: "Yinelenen" }, { id: "kötü id!", label: "Geçersiz" }],
      scale: { VERY_GOOD: "Mükemmel" },
      extraFields: [{ id: "kitap", label: "Okuduğum Kitap", scope: "class" }, { id: "kulup", label: "Kulübü", scope: "other" }],
    });
    expect(form.criteria).toEqual([{ id: "ok", label: "Kriter" }]);
    expect(form.scale.VERY_GOOD).toBe("Mükemmel");
    expect(form.scale.GOOD).toBe("İyi");
    expect(form.extraFields).toEqual([
      { id: "kitap", label: "Okuduğum Kitap", scope: "class" },
      { id: "kulup", label: "Kulübü", scope: "student" },
    ]);
    expect(EVALUATION_PRESETS.etut.config.criteria.length).toBeGreaterThanOrEqual(6);

    expect(normalizeReportDesign("bozuk")).toEqual(DEFAULT_REPORT_DESIGN);
    const d = normalizeReportDesign({
      logoKey: "../../etc/passwd",
      theme: "bilinmeyen",
      accent: "burgundy",
      blocks: ["summary", "comments", "comments", "yok"],
      writtenMode: "course",
      showInstitutionAvg: false,
      signatures: ["Mesul", "Veli"],
    });
    expect(d.logoKey).toBe("");
    expect(d.theme).toBe("modern");
    expect(d.accent).toBe("burgundy");
    expect(d.blocks).toEqual(["summary", "comments"]);
    expect(d.writtenMode).toBe("course");
    expect(d.showInstitutionAvg).toBe(false);
    expect(d.signatures).toEqual(["Mesul", "Veli"]);

    const sel = normalizeTermSelection({ examIds: ["e1", "e1"], classExtras: { c1: { kitap: "Emsile", bos: "  " } } });
    expect(sel).toEqual({ examIds: ["e1"], assessmentTitles: null, commentKeys: null, classExtras: { c1: { kitap: "Emsile" } } });
    expect(parseRatings('{"a":"VERY_GOOD","b":"INVALID"}')).toEqual({ a: "VERY_GOOD" });
    expect(parseExtras('{"kulup":"Sanat","bos":""}')).toEqual({ kulup: "Sanat" });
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
