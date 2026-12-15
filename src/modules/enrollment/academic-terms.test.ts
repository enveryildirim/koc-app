import { describe, expect, it } from "vitest";
import { suggestTerms } from "./academicYear";

describe("önerilen dönemler", () => {
  it("yılı eşit böler, uçlar yılın uçlarıdır, aralar boşluksuz", () => {
    const terms = suggestTerms(["1. devre", "2. devre", "Yaz devresi"], "2026-09-01", "2027-08-31");
    expect(terms[0]).toMatchObject({ name: "1. devre", startsOn: "2026-09-01" });
    expect(terms[2].endsOn).toBe("2027-08-31");
    expect(terms[1].startsOn > terms[0].endsOn && terms[2].startsOn > terms[1].endsOn).toBe(true);
    expect(Date.parse(terms[1].startsOn) - Date.parse(terms[0].endsOn)).toBe(86400000);
  });
});
