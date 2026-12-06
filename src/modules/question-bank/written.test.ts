import { describe, expect, it } from "vitest";
import { countBlanks, joinMarks, normalizeAnswer, opticalLetter, parseContent, searchKey, textDir } from "./written";

describe("soru metni ve cevap", () => {
  it.each([
    ["MC", "b", 4, "B"],
    ["MC", "E", 4, ""], // 4 şıklı soruda E yok
    ["MC", "AB", undefined, ""],
    ["TF", "Doğru", undefined, "D"],
    ["TF", "(Y)", undefined, "Y"],
    ["TF", "belki", undefined, ""],
    ["FILL", ["Ankara", " 1923 "], undefined, "Ankara | 1923"],
    ["FILL", " | ", undefined, ""],
    ["OPEN", "  serbest  ", undefined, "serbest"],
  ] as const)("normalizeAnswer(%s, %j) = %j", (type, v, n, out) => {
    expect(normalizeAnswer(type, v, n)).toBe(out);
  });

  it("opticalLetter: D/Y optikte A/B; açık uçlu optikte yok", () => {
    expect(opticalLetter("TF", "D")).toBe("A");
    expect(opticalLetter("TF", "Y")).toBe("B");
    expect(opticalLetter("MC", "C")).toBe("C");
    expect(opticalLetter("OPEN", "metin")).toBe("");
  });

  it("joinMarks: boşluktan sonra tek kalan hareke harfe bağlanır (□ görünmesin)", () => {
    expect(joinMarks("ن َ")).toBe("نَ");
    expect(joinMarks("لِيَنْصُرْن َ")).toBe("لِيَنْصُرْنَ");
    expect(joinMarks("Türkçe metin değişmez")).toBe("Türkçe metin değişmez");
  });

  it("parseContent: bozuk JSON null, harekeler düzeltilir", () => {
    expect(parseContent("{")).toBeNull();
    expect(parseContent(JSON.stringify({ stem: "ك َ", options: ["ب ِ", 3] }))).toEqual({ stem: "كَ", options: ["بِ", "3"] });
  });

  it("searchKey: Türkçe harf, şapka ve kesme işareti farkı aramayı etkilemez", () => {
    expect(searchKey("Kur'ân-ı Kerîm")).toBe(searchKey("kuran i kerim"));
    expect(searchKey("İLMİHAL")).toBe("ilmihal");
  });

  it("textDir harf çoğunluğuna bakar", () => {
    expect(textDir("بِسْمِ اللَّهِ yazınız ve okuyunuz")).toBe("ltr");
    expect(textDir("بِسْمِ اللَّهِ الرَّحْمَنِ")).toBe("rtl");
  });

  it("countBlanks: ___, .... ve …… boşluk sayılır", () => {
    expect(countBlanks("___ ile .... ve ……")).toBe(3);
    expect(countBlanks("Bir. İki.")).toBe(0);
  });
});
