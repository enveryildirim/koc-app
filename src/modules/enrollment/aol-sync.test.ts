import { describe, expect, it } from "vitest";
import { aolOfficialScore, maskUsername, readCredentialRows, rowsFromText } from "./aol-sync";

// Yapay kimlik numaraları ve şifreler
describe("readCredentialRows", () => {
  it("başlıksız iki sütunu T.C. ve şifre olarak okur, Excel'in .0 ekini atar", () => {
    const { credentials, issues } = readCredentialRows([["12345678901.0", "sifre1"], ["23456789012", "ş i f"]]);
    expect(issues).toEqual([]);
    expect(credentials).toEqual([
      { line: 1, studentNo: "", username: "12345678901", password: "sifre1" },
      { line: 2, studentNo: "", username: "23456789012", password: "ş i f" },
    ]);
  });

  it("üç sütunda ilki kurum öğrenci numarasıdır; tanınmayan başlık satırı atlanır", () => {
    const { credentials } = readCredentialRows([["Sıra", "Kim", "Pass"], ["17", "12345678901", "a"], ["", "", ""], ["18", "23456789012", "b"]]);
    expect(credentials.map((c) => [c.line, c.studentNo, c.username])).toEqual([[2, "17", "12345678901"], [4, "18", "23456789012"]]);
  });

  it("başlık satırında sütunları adından bulur", () => {
    const { credentials } = readCredentialRows([["Şifre", "Ad Soyad", "T.C. Kimlik No", "Öğrenci No"], ["p1", "Ahmet", "12345678901", "5"]]);
    expect(credentials).toEqual([{ line: 2, studentNo: "5", username: "12345678901", password: "p1" }]);
    expect(readCredentialRows([["Ad", "Şifre"], ["x", "y"]]).issues[0].message).toContain("T.C.");
  });

  it("hatalı ve yinelenen satırları atlayıp bildirir", () => {
    const { credentials, issues } = readCredentialRows([["12345678901", "a"], ["12a", "b"], ["23456789012", ""], ["12345678901", "c"]]);
    expect(credentials).toHaveLength(1);
    expect(issues.map((i) => i.line)).toEqual([2, 3, 4]);
    expect(issues[2].message).toContain("123*****901");
  });
});

describe("rowsFromText", () => {
  it("sekme, noktalı virgül ve boşluk ayraçlarını tanır", () => {
    expect(rowsFromText("\ufeff1\t2\n3\t4")).toEqual([["1", "2"], ["3", "4"]]);
    expect(rowsFromText("1;2;3")).toEqual([["1", "2", "3"]]);
    expect(rowsFromText("  12345678901   sifre ")).toEqual([["12345678901", "sifre"]]);
  });
});

describe("maskUsername ve puan kuralı", () => {
  it("kimlik numarasını maskeler", () => {
    expect(maskUsername("12345678901")).toBe("123*****901");
    expect(maskUsername("123456")).toBe("12**56");
  });

  it("sayı puanı yuvarlar, boş ve aralık dışı puanı yazmaz", () => {
    expect(aolOfficialScore(67.5)).toBe(68);
    expect(aolOfficialScore(0)).toBe(0);
    expect(aolOfficialScore(null)).toBeUndefined();
    expect(aolOfficialScore(140)).toBeUndefined();
  });
});
