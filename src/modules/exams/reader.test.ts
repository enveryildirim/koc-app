import { describe, expect, it } from "vitest";
import { contiguous, defaultReaderFormat, parseReaderFormat, readerFormatError, readLine, writeLine } from "./reader";

const sections = [{ name: "Türkçe", count: 5 }, { name: "Matematik", count: 4 }];

describe("optik okuyucu TXT satırı", () => {
  it("writeLine → readLine aynı öğrenciyi verir (varsayılan biçim)", () => {
    const f = defaultReaderFormat(sections);
    const p = { name: "AYŞE YILMAZ", studentNo: "123", booklet: "B", answers: "ABCDA" + "DC B" };
    const line = writeLine(p, f, sections);
    expect(readLine(line, f, sections, 4)).toEqual({ name: "AYŞE YILMAZ", studentNo: "000123", booklet: "B", answers: "ABCDA" + "DC B" });
  });

  it("geçersiz karakter boş, çift işaret '*' olarak okunur; şık sayısı dışındaki harf boştur", () => {
    const f = { ...defaultReaderFormat(sections), bookletStart: 0 };
    const line = " ".repeat(32) + "a*E?." + "ABCD";
    const r = readLine(line, f, sections, 4); // LGS: 4 şık, E geçersiz
    expect(r.answers).toBe("A*   " + "ABCD");
    expect(r.booklet).toBe("");
  });

  it("satır kısa kalırsa eksik cevaplar boş sayılır", () => {
    const f = defaultReaderFormat(sections);
    expect(readLine("X".repeat(32) + "AB", f, sections, 5).answers).toBe("AB   " + "    ");
  });

  it("her bölüm ayrı sütundan başlayabilir", () => {
    const f = { ...defaultReaderFormat(sections), sectionStarts: [40, 60] };
    const p = { name: "A", studentNo: "1", booklet: "A", answers: "AAAAA" + "BBBB" };
    const line = writeLine(p, f, sections);
    expect(line.slice(39, 44)).toBe("AAAAA");
    expect(line.slice(59, 63)).toBe("BBBB");
    expect(readLine(line, f, sections, 5).answers).toBe(p.answers);
  });
});

describe("okuyucu biçimi", () => {
  it("contiguous: bölümler arka arkaya", () => {
    expect(contiguous(33, sections)).toEqual([33, 38]);
  });

  it("parseReaderFormat: boş ya da bozuk JSON varsayılana döner; eksik bölüm öncekinin arkasına eklenir", () => {
    expect(parseReaderFormat("", sections)).toEqual(defaultReaderFormat(sections));
    expect(parseReaderFormat("{bozuk", sections)).toEqual(defaultReaderFormat(sections));
    const f = parseReaderFormat(JSON.stringify({ sectionStarts: [50], bookletStart: 0 }), sections);
    expect(f.sectionStarts).toEqual([50, 55]);
    expect(f.bookletStart).toBe(0);
  });

  it("readerFormatError: çakışan bloklar ve geçersiz sütun yakalanır", () => {
    const f = defaultReaderFormat(sections);
    expect(readerFormatError(f, sections)).toBeNull();
    expect(readerFormatError({ ...f, sectionStarts: [33, 35] }, sections)).toMatch(/çakışıyor/);
    expect(readerFormatError({ ...f, noLen: 0 }, sections)).toMatch(/no/);
    expect(readerFormatError({ ...f, sectionStarts: [33] }, sections)).toMatch(/Her bölüm/);
  });
});
