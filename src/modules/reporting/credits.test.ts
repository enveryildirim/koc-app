import { describe, expect, it } from "vitest";
import { creditSummary, GRADUATION_DEFAULTS, normalizeGraduation } from "./credits";

const c = (subjectId: string, scope: string, credit: number | null, official?: number | null) => {
  const [y, t] = scope.split(":");
  return { scope, year: Number(y), term: Number(t), subjectId, code: subjectId.toUpperCase(), name: `Ders ${subjectId}`, credit, ...(official === undefined ? {} : { official }) };
};

describe("kredi ve mezuniyet", () => {
  it("geçilen ders bir kez sayılır, kalınan ders önerilir, şu anki dönem bekleyen sayılır", () => {
    const s = creditSummary({
      priorCredit: 100,
      courses: [
        c("a", "2025:1", 5, 40), c("a", "2025:2", 5, 70), // ikinci denemede geçti: 5
        c("b", "2025:1", 4, 30), c("b", "2025:2", 4, null), // kaldı, sonra girmedi
        c("d", "2025:1", null, 80), // geçti, kredisi bilinmiyor
        c("e", "2025:2", 2), // geçmiş dönem, sonuç yok
        c("f", "2026:1", 3), // bu dönem
        c("g", "2025:1", 6, 20), // kaldı (en eski, büyük kredi)
      ],
    }, { required: 170, termMax: 8 }, "2026:1");
    expect(s).toMatchObject({ prior: 100, earnedHere: 5, passedCount: 2, total: 105, remaining: 65, inProgressCredit: 3, remainingAfterCurrent: 62, failedCredit: 10 });
    expect(s.failed.map((x) => x.subjectId)).toEqual(["g", "b"]);
    expect(s.suggested.map((x) => x.subjectId)).toEqual(["g"]);
    expect(s.later.map((x) => x.subjectId)).toEqual(["b"]);
    expect(s.noResult.map((x) => x.subjectId)).toEqual(["e"]);
    expect(s.unknownCredit).toBe(1);
  });

  it("önceki kredi yoksa 0 sayılır, kalan eksi olmaz; bozuk ayar varsayılana döner", () => {
    expect(creditSummary({ priorCredit: null, courses: [] }, GRADUATION_DEFAULTS)).toMatchObject({ prior: null, total: 0, remaining: 170 });
    expect(creditSummary({ priorCredit: 200, courses: [] }, GRADUATION_DEFAULTS).remaining).toBe(0);
    expect(normalizeGraduation({ required: "170", termMax: 35 })).toEqual(GRADUATION_DEFAULTS);
    expect(normalizeGraduation({ required: 160, termMax: 30 })).toEqual({ required: 160, termMax: 30 });
  });
});
