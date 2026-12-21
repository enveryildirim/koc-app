import { describe, expect, it } from "vitest";
import { aolAbsent, aolOfficialScore, readCredentialRows, rowsFromText, transcriptResults } from "./aol-sync";

// Yapay okul numaraları ve şifreler
describe("readCredentialRows", () => {
  it("başlıksız satırda sıra Öğrenci No, Okul No, şifre; Excel'in .0 ekini atar", () => {
    const { credentials, issues } = readCredentialRows([["5001", "123456.0", "sifre1"], ["5002", "234567", "ş i f"]]);
    expect(issues).toEqual([]);
    expect(credentials).toEqual([
      { line: 1, studentNo: "5001", schoolNo: "123456", password: "sifre1" },
      { line: 2, studentNo: "5002", schoolNo: "234567", password: "ş i f" },
    ]);
  });

  it("tanınmayan başlık satırını ve boş satırı atlar", () => {
    const { credentials } = readCredentialRows([["Sıra", "Numara?", "Pass"], ["17", "123456", "a"], ["", "", ""], ["18", "234567", "b"]]);
    expect(credentials.map((c) => [c.line, c.studentNo, c.schoolNo])).toEqual([[2, "17", "123456"], [4, "18", "234567"]]);
  });

  it("başlık satırında sütunları adından bulur; Öğrenci No ile Okul No karışmaz", () => {
    const { credentials } = readCredentialRows([["Şifre", "Ad Soyad", "AÖL Okul No", "Öğrenci No"], ["p1", "Ahmet", "123456", "5"]]);
    expect(credentials).toEqual([{ line: 2, studentNo: "5", schoolNo: "123456", password: "p1" }]);
    expect(readCredentialRows([["Öğrenci No", "Şifre"], ["5", "y"]]).issues[0].message).toContain("Okul No");
  });

  it("hatalı ve yinelenen satırları atlayıp bildirir", () => {
    const { credentials, issues } = readCredentialRows([["1", "123456", "a"], ["2", "12a", "b"], ["3", "234567", ""], ["4", "123456", "c"]]);
    expect(credentials).toHaveLength(1);
    expect(issues.map((i) => i.line)).toEqual([2, 3, 4]);
    expect(issues[2].message).toContain("123456");
  });
});

describe("rowsFromText", () => {
  it("sekme, noktalı virgül ve boşluk ayraçlarını tanır", () => {
    expect(rowsFromText("\ufeff1\t2\n3\t4")).toEqual([["1", "2"], ["3", "4"]]);
    expect(rowsFromText("1;2;3")).toEqual([["1", "2", "3"]]);
    expect(rowsFromText("  5001  123456   sifre ")).toEqual([["5001", "123456", "sifre"]]);
  });
});

describe("puan kuralı", () => {
  it("sayı puanı yuvarlar, boş ve aralık dışı puanı yazmaz", () => {
    expect(aolOfficialScore(67.5)).toBe(68);
    expect(aolOfficialScore(0)).toBe(0);
    expect(aolOfficialScore(null)).toBeUndefined();
    expect(aolOfficialScore(140)).toBeUndefined();
  });
});

describe("girmedi kuralı ve not dökümü", () => {
  it("SINAV DURUMU 'GİRMEDİ' ise puan boş (girmedi) olur", () => {
    expect(aolAbsent("GİRMEDİ")).toBe(true);
    expect(aolAbsent("girmedi")).toBe(true);
    expect(aolAbsent("GİRDİ")).toBe(false);
    expect(aolAbsent(null)).toBe(false);
    expect(aolOfficialScore(null, "GİRMEDİ")).toBeNull();
    expect(aolOfficialScore(55, "GİRDİ")).toBe(55);
  });

  const row = (code: string, term: string, score: number | null, examStatus: string | null, passed: boolean) =>
    ({ code, name: `DERS ${code}`, credit: 2, score, examStatus, term, passed });

  it("yalnızca istenen dönemin sonucu olan satırlarını alır; başarılı satır önceliklidir", () => {
    const rows = [
      row("111", "2025-1", 80, "GİRDİ", true),
      row("441", "2025-2", 40, "GİRDİ", false),
      row("441", "2025-2", 60, "GİRDİ", true), // ek dönemde geçti
      row("998", "2025-2", null, "GİRMEDİ", false),
      row("163", "2026-1", null, null, false), // sınavı yapılmadı
    ];
    const r = transcriptResults(rows, "2025-2");
    expect([...r.keys()].sort()).toEqual(["441", "998"]);
    expect(r.get("441")?.score).toBe(60);
    expect(r.get("998")?.score).toBeNull();
    expect(transcriptResults(rows, "2026-1").size).toBe(0);
    expect(transcriptResults([row("441", "2025-2", 60, "GİRDİ", true), row("441", "2025-2", 40, "GİRDİ", false)], "2025-2").get("441")?.score).toBe(60);
  });
});
