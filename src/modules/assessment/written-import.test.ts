import { describe, expect, it } from "vitest";
import { parseWrittenScore } from "./written-import";

describe("yazılı sonuç puanı", () => {
  it("boş atlanır, G gelmedi, sayı en yüksek puana kadar; aksi geçersiz", () => {
    expect(parseWrittenScore("", 100)).toBeUndefined();
    expect(parseWrittenScore(" G ", 100)).toBeNull();
    expect(parseWrittenScore("girmedi", 100)).toBeNull();
    expect(parseWrittenScore("87,25", 100)).toBe(87.3);
    expect(parseWrittenScore(150, 200)).toBe(150);
    expect(parseWrittenScore(101, 100)).toBeNaN();
    expect(parseWrittenScore("yok", 100)).toBeNaN();
  });
});
