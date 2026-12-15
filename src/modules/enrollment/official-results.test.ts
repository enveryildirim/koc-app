import { describe, expect, it } from "vitest";
import { formatOfficialScore, officialOutcome, parseOfficialScore } from "./official-results";

describe("resmî sınav sonucu", () => {
  it("50 ve üstü geçer, boş puan girmedi, kayıt yoksa sonuç yok", () => {
    expect([100, 50, 49, 0].map(officialOutcome)).toEqual(["passed", "passed", "failed", "failed"]);
    expect(officialOutcome(null)).toBe("absent");
    expect(officialOutcome(undefined)).toBe("missing");
  });

  it("Excel puan hücresi: sayı, G / Girmedi, boş, geçersiz", () => {
    expect([67, "67", " 45 ", "67,5", "0", 100].map(parseOfficialScore)).toEqual([67, 67, 45, 68, 0, 100]);
    expect(["G", "g", "Girmedi", "GIRMEDI", "-"].map(parseOfficialScore)).toEqual([null, null, null, null, null]);
    expect(["", null, undefined, "  "].map(parseOfficialScore)).toEqual([undefined, undefined, undefined, undefined]);
    expect(["101", "-5", "abc", "G1"].map(parseOfficialScore).every(Number.isNaN)).toBe(true);
    expect([undefined, null, 42].map(formatOfficialScore)).toEqual(["—", "Girmedi", "42"]);
  });
});
