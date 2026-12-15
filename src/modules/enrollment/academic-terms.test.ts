import { describe, expect, it } from "vitest";
import { nextLevelName, suggestTerms } from "./academicYear";

describe("önerilen dönemler", () => {
  it("yılı eşit böler, uçlar yılın uçlarıdır, aralar boşluksuz", () => {
    const terms = suggestTerms(["1. devre", "2. devre", "Yaz devresi"], "2026-09-01", "2027-08-31");
    expect(terms[0]).toMatchObject({ name: "1. devre", startsOn: "2026-09-01" });
    expect(terms[2].endsOn).toBe("2027-08-31");
    expect(terms[1].startsOn > terms[0].endsOn && terms[2].startsOn > terms[1].endsOn).toBe(true);
    expect(Date.parse(terms[1].startsOn) - Date.parse(terms[0].endsOn)).toBe(86400000);
  });
});

describe("seviye adı", () => {
  it("addaki son sayı bir artar; sayı yoksa öneri yok", () => {
    expect(nextLevelName("SEVİYE-1")).toBe("SEVİYE-2");
    expect(nextLevelName("Seviye 2 A")).toBe("Seviye 3 A");
    expect(nextLevelName("9-A Seviye 3")).toBe("9-A Seviye 4");
    expect(nextLevelName("Hazırlık")).toBeNull();
  });
});
