import { describe, expect, it } from "vitest";
import type { ScanResult } from "./scan";
import { pendingQuestions, reviewIssues, scanNumber, type Sheet } from "./session";

const scan: ScanResult = {
  markers: [], studentNo: "000023", studentBubbles: [], studentSource: "grid", studentIssue: null,
  booklet: "B", rotation: 0, oriented: true, version: 2,
  questions: [
    { marked: [], status: "uncertain", bubbles: [] },
    { marked: [0, 2], status: "multiple", bubbles: [] },
    { marked: [], status: "blank", bubbles: [] },
  ],
};
const example: Sheet = {
  number: 1, fileName: "form.jpg", status: "done", studentNo: "000023", booklet: "B", answers: [[], [0, 2], []], reviewed: [],
  scan,
};
const context = { students: { "23": "Öğrenci" }, booklets: ["A", "B"], versions: {}, counts: new Map<string, number>(), personal: false };

describe("seri okutma kontrolü", () => {
  it("gerçek boşu ayırır, belirsiz ve çift işaretleri öğretmenin kararına kadar bekletir", () => {
    expect(pendingQuestions(example)).toEqual([0, 1]);
    expect(reviewIssues(example, context)).toEqual(["2 soruyu kontrol edin"]);
    const reviewed = { ...example, answers: [[], [2], []], reviewed: [0, 1] };
    expect(reviewIssues(reviewed, context)).toEqual([]);
  });

  it("boş numarayı sıfırla eşleştirmez ve eksik kitapçığı bekletir", () => {
    expect(scanNumber("000")).toBe("0");
    expect(scanNumber(" ")).toBe("");
    expect(reviewIssues({ ...example, studentNo: "", booklet: "", reviewed: [0, 1] }, { ...context, students: { "0": "Öğrenci" } })).toEqual(["Öğrenci eşleşmedi", "Kitapçık seçin"]);
  });

  it("çift form ve mevcut sonucu ayırır, onayı doğru sürüme bağlar", () => {
    const reviewed = { ...example, reviewed: [0, 1] };
    const duplicate = { ...context, versions: { "23": "current" }, counts: new Map([["23", 2]]) };
    expect(reviewIssues({ ...reviewed, replace: "earlier" }, duplicate)).toEqual(["Aynı öğrenciye ait birden fazla form var", "Mevcut sonuç için onay gerekiyor"]);
    expect(reviewIssues({ ...reviewed, replace: "current" }, { ...duplicate, counts: new Map([["23", 1]]) })).toEqual([]);
  });

  it("kişisel formda farklı kimliği ve şerit doğrulamasını kayda hazır saymaz", () => {
    const reviewed = { ...example, reviewed: [0, 1] };
    expect(reviewIssues(reviewed, { ...context, personal: true })).toEqual(["Öğrenci numarasını doğrulayın"]);
    expect(reviewIssues({ ...reviewed, scan: { ...scan, studentSource: "id", studentNo: "24" } }, { ...context, personal: true })).toEqual(["Kimlik şeridi farklı bir öğrenciye ait"]);
  });
});
