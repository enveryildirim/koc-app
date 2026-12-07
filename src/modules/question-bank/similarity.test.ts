import { describe, expect, it } from "vitest";
import { groupSimilar } from "./similarity";

const sorted = (gs: string[][]) => gs.map((g) => [...g].sort()).sort((a, b) => a[0].localeCompare(b[0]));

describe("groupSimilar", () => {
  const pairs = {
    a: [{ id: "b", kind: "same" as const }],
    b: [{ id: "a", kind: "same" as const }, { id: "c", kind: "same" as const }],
    c: [{ id: "b", kind: "same" as const }, { id: "d", kind: "sibling" as const }],
    d: [{ id: "c", kind: "sibling" as const }],
    x: [{ id: "y", kind: "sibling" as const }],
  };

  it("aynı soru çiftlerini zincir hâlinde birleştirir, benzerleri katmaz", () => {
    expect(sorted(groupSimilar(pairs, true))).toEqual([["a", "b", "c"]]);
  });

  it("benzerler dahil edilince gruplar genişler", () => {
    expect(sorted(groupSimilar(pairs, false))).toEqual([["a", "b", "c", "d"], ["x", "y"]]);
  });

  it("çift yoksa grup yok", () => {
    expect(groupSimilar({}, true)).toEqual([]);
  });
});
