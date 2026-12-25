import { describe, expect, it } from "vitest";
import { itemAnalysis } from "./items";
import type { ExamSection } from "./domain";

/** Tek bölümlü 2 soruluk sınav: 1. soru ayırt edici, 2. sorunun anahtarı yanlış girilmiş (herkes başarılıysa C seçmiş). */
const sec: ExamSection = { name: "Genel", count: 2, keyA: "AB", keyB: "", topics: ["Kesir", "Oran"] };

/** n öğrenci: ilk yarısı güçlü (1. soruyu doğru, 2. soruda C), ikinci yarısı zayıf (1. soruyu yanlış, 2. soruda B). */
function results(n: number) {
  return Array.from({ length: n }, (_, i) => ({ answers: i < n / 2 ? "AC" : "DB", booklet: "A" }));
}

describe("madde analizi", () => {
  it("güçlük, şık dağılımı ve ayırt edicilik", () => {
    const { items } = itemAnalysis([sec], results(20), 4);
    const q1 = items[0];
    expect(q1).toMatchObject({ q: 1, key: "A", topic: "Kesir", n: 20, p: 50, blank: 0, double: 0 });
    expect(q1.choices).toEqual({ A: 50, B: 0, C: 0, D: 50 });
    expect(q1.d).toBe(1); // üst grup hep doğru, alt grup hep yanlış
  });

  it("başarılı öğrenciler başka şıkkı seçiyorsa anahtar hatası olabilir diye işaretler", () => {
    const { items } = itemAnalysis([sec], results(20), 4);
    expect(items[1].flag).toBe("KEY");
    expect(items[1].topDistractor).toMatchObject({ letter: "C", upperPct: 100 });
  });

  it("sonuçların sırası analizi değiştirmez", () => {
    const r = results(20);
    expect(itemAnalysis([sec], [...r].reverse(), 4)).toEqual(itemAnalysis([sec], r, 4));
  });

  it("B kitapçığı eşlemeyle A sırasına çevrilir; eşlemesi yoksa atlanır", () => {
    const withB: ExamSection = { ...sec, keyB: "BA", bOrder: [1, 0] };
    // B'de cevap "BA" = A sırasında "AB": iki soru da doğru
    const { items } = itemAnalysis([withB], [{ answers: "BA", booklet: "B" }], 4);
    expect(items.map((i) => i.p)).toEqual([100, 100]);
    const none = itemAnalysis([{ ...sec, keyB: "BA" }], [{ answers: "BA", booklet: "B" }], 4);
    expect(none.skipped).toEqual([{ booklet: "B", section: "Genel", count: 1 }]);
    expect(none.items[0].n).toBe(0);
  });

  it("tek katılımcıda ayırt edicilik hesaplanmaz", () => {
    expect(itemAnalysis([sec], results(1), 4).items[0].d).toBeNull();
  });

  it("B kitapçığında iptal edilen soru istatistiğe girmez ve sonraki sorunun konumu korunur", () => {
    const section = { ...sec, keyA: "?B", keyB: "B?", bOrder: [1, 0] };
    const { items } = itemAnalysis([section], [{ answers: "BC", booklet: "B" }], 4);
    expect(items.map(({ q, n, p, flag }) => ({ q, n, p, flag }))).toEqual([
      { q: 1, n: 0, p: 0, flag: null },
      { q: 2, n: 1, p: 100, flag: null },
    ]);
  });

  it("çok bölümlü sınavda soru numaraları bölümler boyunca kesintisiz gider", () => {
    const second: ExamSection = { name: "İlmihal", count: 2, keyA: "CD", keyB: "" };
    const { items } = itemAnalysis([sec, second], [{ answers: "ABCD", booklet: "A" }], 4);
    expect(items.map((item) => [item.section, item.q])).toEqual([
      ["Genel", 1],
      ["Genel", 2],
      ["İlmihal", 3],
      ["İlmihal", 4],
    ]);
  });
});
