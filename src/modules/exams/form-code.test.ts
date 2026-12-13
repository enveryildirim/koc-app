import { describe, expect, it } from "vitest";
import { examScanCode } from "./form-code";

const section = { name: "Matematik", count: 2, keyA: "AB", keyB: "BA", items: ["one", "two"], bOrder: [1, 0] };
const exam = { id: "exam-one", type: "LGS", secs: [section], letters: ["A", "B"] };

describe("sınav formu kodu", () => {
  it("sınavı, soru sırasını ve kitapçık eşlemesini ayırır", () => {
    const code = examScanCode(exam);
    expect(examScanCode({ ...exam, id: "exam-two" })).not.toBe(code);
    expect(examScanCode({ ...exam, secs: [{ ...section, items: ["two", "one"] }] })).not.toBe(code);
    expect(examScanCode({ ...exam, secs: [{ ...section, bOrder: [0, 1] }] })).not.toBe(code);
  });

  it("cevap anahtarı düzeltildiğinde mevcut baskıları geçerli tutar", () => {
    expect(examScanCode({ ...exam, secs: [{ ...section, keyA: "BC", keyB: "CB" }] })).toBe(examScanCode(exam));
  });
});
