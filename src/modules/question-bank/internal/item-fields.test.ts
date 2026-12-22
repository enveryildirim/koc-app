import { describe, expect, it } from "vitest";
import { cleanWritten } from "./item-fields";

describe("cleanWritten", () => {
  it("çok uzun boşluklu metni oyalanmadan reddeder", () => {
    const start = performance.now();
    expect(() => cleanWritten({ type: "OPEN", stem: `a${" ".repeat(300_000)}b` }, false)).toThrow("en fazla");
    expect(performance.now() - start).toBeLessThan(500);
  });

  it("baştaki boş satırları ve sondaki boşluğu atar, girintiyi korur", () => {
    expect(cleanWritten({ type: "OPEN", stem: "\n\n  Soru\r\nikinci \n " }, false).content.stem).toBe("  Soru\nikinci");
  });
});
