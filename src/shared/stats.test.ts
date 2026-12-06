import { describe, expect, it } from "vitest";
import { OUTLIER_MIN_N, quantile, splitOutliers, tukeyFences } from "./stats";

describe("uç değer ayırma (Tukey)", () => {
  it("quantile Excel ÇEYREK.DAHİL ile aynı", () => {
    expect(quantile([1, 2, 3, 4], 0.25)).toBe(1.75);
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(Number.isNaN(quantile([], 0.5))).toBe(true);
  });

  it(`${OUTLIER_MIN_N} kişiden az grupta ayırma yapılmaz`, () => {
    const s = splitOutliers([10, 50, 52, 55, 58, 60, 100], (x) => x);
    expect(s.fences).toBeNull();
    expect(s.kept).toHaveLength(7);
  });

  it("çok düşük ve çok yüksek değerler ayrılır, ortadakiler kalır", () => {
    const v = [5, 50, 52, 54, 55, 56, 58, 60, 99];
    const s = splitOutliers(v, (x) => x);
    expect(s.low).toEqual([5]);
    expect(s.high).toEqual([99]);
    expect(s.kept).toHaveLength(7);
  });

  it("sonuçların yarısından fazlası aynıysa (IQR = 0) sınır yok", () => {
    expect(tukeyFences([70, 70, 70, 70, 70, 70, 70, 10, 95])).toBeNull();
  });
});
