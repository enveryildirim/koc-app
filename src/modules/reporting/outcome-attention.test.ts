import { describe, expect, it } from "vitest";
import { repeatedOutcomeNeeds } from "./outcome-attention";

const layout = [{ name: "Matematik", count: 2, keyA: "AB", topics: ["Kesirler", "Kesirler"], items: ["q1", "q2"], outcomeIds: ["fractions", "fractions"] }];
const attempt = (day: number, answers: string, booklet = "A") => ({
  id: `r${day}`, studentId: "student", answers, booklet,
  exam: { id: `e${day}`, date: new Date(Date.UTC(2026, 11, day)), sections: JSON.stringify(layout) },
});

describe("kazanım takibi", () => {
  it("son iki denemenin doğru sayısını ve kaynak karne kimliğini saklar", () => {
    const [need] = repeatedOutcomeNeeds([attempt(2, "BA"), attempt(6, "  ")]);
    expect(need.outcomeId).toBe("fractions");
    expect(need.measures.map((m) => [m.resultId, m.correct, m.total, m.canPractice])).toEqual([["r6", 0, 2, true], ["r2", 0, 2, true]]);
  });

  it("tek düşük ölçüm, eşlemesiz kitapçık ve son ölçümde toparlanma için uyarı üretmez", () => {
    expect(repeatedOutcomeNeeds([attempt(2, "BA"), attempt(3, "BA", "B")])).toEqual([]);
    expect(repeatedOutcomeNeeds([attempt(2, "BA"), attempt(3, "BA"), attempt(4, "AB")])).toEqual([]);
  });
});
