import { describe, expect, it } from "vitest";
import { choosePracticeQuestions } from "./practice";

const q = (id: string, seen = false, uses = 0) => ({ id, seen, uses });
describe("çalışma kâğıdı önerisi", () => {
  it("farklı kazanımlara yer açar, sınıfın görmediği soruları önce alır ve soru tekrarlamaz", () => {
    expect(choosePracticeQuestions([
      [q("seen", true), q("new"), q("other", false, 1)],
      [q("new"), q("different")],
      [q("third")],
    ])).toEqual(["new", "different", "third", "other", "seen"]);
  });
});
