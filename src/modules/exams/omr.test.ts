import { describe, expect, it } from "vitest";
import { computeLayout } from "@/shared/omr/layout";
import { examFormSpec, examKeys } from "./omr";
import type { ExamSection } from "./domain";

const sections: ExamSection[] = [
  { name: "Ezber", count: 5, keyA: "ACBAD", keyB: "" },
  { name: "İlmihal", count: 5, keyA: "CBBCB", keyB: "BCBBC" },
];

describe("optik form ve inceleme numaralandırması", () => {
  it("examFormSpec soruları baloncuk konumlarını değiştirmeden bölümler boyunca kesintisiz numaralandırır", () => {
    const spec = examFormSpec("Seviye 2", "SERBEST", sections, ["A", "B"]);
    expect(spec.continuousNumbers).toBe(true);
    const continuous = computeLayout(spec);
    const regular = computeLayout({ ...spec, continuousNumbers: false });
    expect(continuous.qLabels.map((l) => l.text)).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
    expect(regular.qLabels[5].text).toBe("1");
    expect(continuous.questions).toEqual(regular.questions);
  });

  it("examKeys her kitapçıkta bölümler boyunca kesintisiz soru numarası döndürür", () => {
    const keys = examKeys(sections, ["A", "B"]);
    expect(keys.A.map((k) => k.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(keys.B.map((k) => k.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(keys.A[5]).toMatchObject({ section: "İlmihal", number: 6, correct: [2] });
  });
});
