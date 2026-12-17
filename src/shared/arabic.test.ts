import { describe, expect, it } from "vitest";
import { splitArabicRuns } from "./arabic";

describe("splitArabicRuns", () => {
  it("yalnızca Latin metni tek parça döner", () => {
    expect(splitArabicRuns("Harf-i med kaçtır?")).toEqual([{ text: "Harf-i med kaçtır?", arabic: false }]);
  });

  it("karışık Türkçe ve Arapça metni doğru ayırır", () => {
    const runs = splitArabicRuns("«كهيعص» kavli şerifinde vâkî olan «عين» lafzı");
    expect(runs).toEqual([
      { text: "«", arabic: false },
      { text: "كهيعص", arabic: true },
      { text: "» kavli şerifinde vâkî olan «", arabic: false },
      { text: "عين", arabic: true },
      { text: "» lafzı", arabic: false },
    ]);
  });

  it("harekeli çok kelimeli Arapça ifadeyi tek parça tutar", () => {
    const runs = splitArabicRuns("1. طَلَبُ الْحَرَكَةِ بِصَوْتٍ خَفِيٍّ");
    expect(runs).toEqual([
      { text: "1. ", arabic: false },
      { text: "طَلَبُ الْحَرَكَةِ بِصَوْتٍ خَفِيٍّ", arabic: true },
    ]);
  });
});
