import { describe, expect, it } from "vitest";
import { autoDetectSummary, parseAutoDetect, suggestionsByPage, type AutoDetectResult } from "./auto-detect";

const q = (over: Record<string, unknown>) => ({
  section: "01 Bölüm 1",
  number: 1,
  answer: null,
  parts: [{ page: 1, x: 0.1, y: 0.1, w: 0.4, h: 0.2 }],
  instruction: null,
  flags: [],
  review: false,
  ...over,
});
const result = (questions: unknown[]): AutoDetectResult => {
  const r = parseAutoDetect({ version: 1, pages: 2, issues: [], questions });
  if (!r) throw new Error("geçersiz örnek");
  return r;
};

describe("soru bulucu sonucu", () => {
  it("bozuk biçimi reddeder", () => {
    expect(parseAutoDetect(null)).toBeNull();
    expect(parseAutoDetect({ version: 2, questions: [] })).toBeNull();
    expect(parseAutoDetect({ version: 1, questions: [q({ parts: [{ page: 0, x: 0, y: 0, w: 1, h: 1 }] })] })).toBeNull();
  });

  it("temiz soru numarası ve cevabıyla, incelemesiz gelir", () => {
    const s = suggestionsByPage(result([q({ number: 7, answer: "C" })]));
    expect(s[1]).toEqual([{ crop: { x: 0.1, y: 0.1, w: 0.4, h: 0.2 }, number: "7", answer: "C", review: false, notes: [] }]);
  });

  it("şüpheli soru kırmızı ve sebebiyle gelir; bilgi işareti sebep sayılmaz", () => {
    const [s] = suggestionsByPage(result([q({ flags: ["options", "alternative"], review: true })]))[1];
    expect(s.review).toBe(true);
    expect(s.notes).toEqual(["A–D şıkları bulunamadı", "aynı numaralı alternatif soru (ör. mezhebe göre)"]);
  });

  it("bölünmüş sorunun devamı sonraki sayfada numarasız, incelenecek kutu olur", () => {
    const parts = [{ page: 1, x: 0.5, y: 0.7, w: 0.4, h: 0.25 }, { page: 2, x: 0.05, y: 0.1, w: 0.4, h: 0.1 }];
    const s = suggestionsByPage(result([q({ number: 12, parts, flags: ["multi_part"] })]));
    expect(s[1][0]).toMatchObject({ number: "12", review: true, notes: ["devamı ayrı kutuda (s. 2)"] });
    expect(s[2][0]).toMatchObject({ review: true, notes: ["12. sorunun devamı"] });
    expect(s[2][0].number).toBeUndefined();
  });

  it("ortak yönergeli soru kırmızı gelir ve yönergenin yeri yazılır", () => {
    const [s] = suggestionsByPage(result([q({ instruction: { page: 1, x: 0.1, y: 0.02, w: 0.4, h: 0.05 } })]))[1];
    expect(s.review).toBe(true);
    expect(s.notes).toEqual(["ortak yönergesi kesime dahil değil (s. 1)"]);
  });

  it("geçersiz cevabı ve sayfa dışına taşan kutuyu düzeltir", () => {
    const [s] = suggestionsByPage(result([q({ answer: "?", parts: [{ page: 1, x: 0.9, y: -0.1, w: 0.3, h: 0.5 }] })]))[1];
    expect(s.answer).toBe("");
    expect(s.crop.x + s.crop.w).toBeLessThanOrEqual(1);
    expect(s.crop.y).toBe(0);
  });

  it("özet soru ve incelenecek kutu sayısını söyler", () => {
    expect(autoDetectSummary(result([q({}), q({ number: 2, review: true, flags: ["options"] })]))).toBe(
      "Soru bulucu 2 soru buldu, 1 kutu incelenmeli (kırmızı).",
    );
    expect(autoDetectSummary(result([]))).toContain("bulamadı");
  });
});
