import { describe, expect, it } from "vitest";
import { cropTranscriptDraft, textInPdfCrop } from "./pdf-crop-text";

const viewport = { transform: [2, 0, 0, -2, 0, 400], width: 400, height: 400 };
const item = (str: string, x: number, y: number, width: number, rotate = false) => ({
  str, fontName: "regular", dir: "ltr", transform: rotate ? [0, 10, -10, 0, x, y] : [10, 0, 0, 10, x, y], width, height: 10,
});

describe("PDF soru kesiminin metni", () => {
  it("yan sütunu dışarıda bırakır ve aynı satırdaki parçaları ekrandaki sıraya dizer", () => {
    const items = [item("D) Dört", 149, 142, 25), item("soru", 132, 163, 14), item("Sol sütun", 15, 163, 48),
      item("Sağdaki", 110, 163, 19), item("C) Üç", 110, 142, 25), item("B) İki", 149, 152, 20), item("A) Bir", 110, 152, 20)];
    expect(textInPdfCrop(items, {}, viewport, { x: 0.52, y: 0.12, w: 0.46, h: 0.24 })).toEqual({
      text: "Sağdaki soru\nA) Bir B) İki\nC) Üç D) Dört", clipped: false,
    });
  });

  it("kenardan kesilen metin parçasını dışarıda bırakıp önizlemeyi uyarır", () => {
    const items = [item("Sınırı geçen yazı", 10, 163, 100), item("Kutu içi", 43, 147, 36)];
    expect(textInPdfCrop(items, {}, viewport, { x: 0.20, y: 0.12, w: 0.28, h: 0.22 })).toEqual({ text: "Kutu içi", clipped: true });
  });

  it("döndürülmüş sayfada ekrandaki kutuyu kullanır ve boş sayfada boş sonuç verir", () => {
    const rotated = { ...viewport, transform: [0, 2, 2, 0, 0, 0] };
    const crop = { x: 0.5, y: 0.1, w: 0.5, h: 0.4 };
    const items = [item("Döndürülmüş soru", 35, 120, 50, true), item("Başka sütun", 35, 25, 40, true)];
    expect(textInPdfCrop(items, {}, rotated, crop).text).toBe("Döndürülmüş soru");
    expect(textInPdfCrop([], {}, rotated, crop)).toEqual({ text: "", clipped: false });
  });

  it("açık şıkları ayırır ve cevap tahmini doldurmaz", () => {
    expect(cropTranscriptDraft("4. 2 + 2 kaçtır?\nA) 3 B) 4\nC) 5 D) 6")).toEqual({ stem: "2 + 2 kaçtır?", options: ["3", "4", "5", "6"] });
    const raw = "1. Birinci soru?\n2. İkinci soru?";
    expect(cropTranscriptDraft(raw)).toEqual({ stem: raw });
  });
});
