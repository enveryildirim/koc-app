import { describe, expect, it } from "vitest";
import type { ScanResult } from "./scan";
import { differentAnswers, lookalikeOf, pendingQuestions, repeatOf, reviewIssues, scanNumber, type Sheet } from "./session";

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
    expect(reviewIssues({ ...reviewed, replace: "earlier" }, duplicate)).toEqual(["Aynı öğrenciye ait birden fazla form var", "Kayıtlı sonuç var"]);
    expect(reviewIssues({ ...reviewed, replace: "current" }, { ...duplicate, counts: new Map([["23", 1]]) })).toEqual([]);
  });

  it("kişisel formda farklı kimliği ve şerit doğrulamasını kayda hazır saymaz", () => {
    const reviewed = { ...example, reviewed: [0, 1] };
    expect(reviewIssues(reviewed, { ...context, personal: true })).toEqual(["Öğrenci numarasını doğrulayın"]);
    expect(reviewIssues({ ...reviewed, scan: { ...scan, studentSource: "id", studentNo: "24" } }, { ...context, personal: true })).toEqual(["Kimlik şeridi farklı bir öğrenciye ait"]);
  });
});

describe("aynı formun yeniden okutulması", () => {
  const students = { "23": "Öğrenci", "24": "Başka öğrenci" };
  /** "ABC-?" : harf işaret, "-" boş, "?" belirsiz (öğretmene sorulan) soru. */
  function read(number: number, answers: string, over: Partial<Sheet> = {}, scanOver: Partial<ScanResult> = {}): Sheet {
    const questions = [...answers].map((a) => ({
      marked: "ABCDE".includes(a) ? ["ABCDE".indexOf(a)] : [], status: a === "?" ? "uncertain" as const : a === "-" ? "blank" as const : "ok" as const, bubbles: [],
    }));
    const studentNo = over.studentNo ?? "23";
    return { ...example, number, studentNo, answers: questions.map((q) => q.marked), scan: { ...scan, studentNo, questions, ...scanOver }, ...over };
  }

  it("aynı öğrencinin aynı cevaplı ikinci okumasını önceki forma bağlar", () => {
    const first = read(1, "ABCDEAB-");
    expect(repeatOf(read(2, "ABCDEAB-"), [first], students)).toBe(first);
    // Bir çekimde belirsiz kalan soru çelişki sayılmaz
    expect(repeatOf(read(2, "ABCDEA?-"), [first], students)).toBe(first);
    // Kaydedilen formda okuma tutulmaz; kaydedilen cevaplara bakılır
    const saved: Sheet = { ...first, status: "saved", scan: undefined };
    expect(repeatOf(read(2, "ABCDEAB-"), [saved], students)).toBe(saved);
  });

  it("cevaplar çelişiyorsa, numara şüpheliyse ya da kâğıt neredeyse boşsa birleştirmez", () => {
    const first = read(1, "ABCDEAB-");
    expect(repeatOf(read(2, "ABCDEAC-"), [first], students)).toBeNull();
    expect(repeatOf(read(2, "ABCDEAB-", { booklet: "A" }), [first], students)).toBeNull();
    expect(repeatOf(read(2, "ABCDEAB-", { studentNo: "24" }), [first], students)).toBeNull();
    expect(repeatOf(read(2, "ABCDEAB-", {}, { studentIssue: "grid" }), [first], students)).toBeNull();
    expect(repeatOf(read(2, "A-------"), [read(1, "A-------")], students)).toBeNull();
    expect(differentAnswers(first, read(2, "ABCDEAC-"))).toBe(1);
  });

  it("kişisel formda kimlik basılı olduğu için boş kâğıdı da tanır", () => {
    const printed = { studentSource: "id" as const };
    const first = read(1, "--------", {}, printed);
    expect(repeatOf(read(2, "--------", {}, printed), [first], students)).toBe(first);
  });

  it("öğrencisi bulunamayan benzer formu birleştirmez, yalnızca söyler", () => {
    const first = read(1, "ABCDEAB-", { studentNo: "" });
    const second = read(2, "ABCDEAB-", { studentNo: "" });
    expect(repeatOf(second, [first], students)).toBeNull();
    expect(lookalikeOf(second, [first], students)).toBe(first);
    expect(lookalikeOf(read(3, "ABCDEAC-", { studentNo: "" }), [first], students)).toBeNull();
    const options = { ...context, students };
    expect(reviewIssues({ ...second, sameAs: 1 }, options)).toEqual(["1. formla aynı görünüyor; aynı kâğıtsa kaldırın", "Öğrenci eşleşmedi"]);
    // Öğretmen öğrenciyi seçince uyarı kalkar
    expect(reviewIssues({ ...second, sameAs: 1, studentNo: "24" }, options)).toEqual([]);
  });
});
