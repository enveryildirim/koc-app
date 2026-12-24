import { describe, expect, it } from "vitest";
import { columnIndex, comparableExams, examKind, examStatus, isReportedExam, questionRange, sectionColumns, sectionIsSubject, statsByColumn } from "./result-read";

const stat = (net: number) => ({ d: net, y: 0, b: 0, net });
const json = (...nets: number[]) => JSON.stringify(nets.map(stat));

describe("karşılaştırılabilir denemeler", () => {
  const pick = (...items: [string, number][]) => comparableExams(items, ([type, questions]) => ({ type, questions }));
  it("kısa deneme uzun denemelerle aynı gruba girmez", () => {
    expect(pick(["LGS", 90], ["LGS", 90], ["LGS", 24])).toEqual([["LGS", 90], ["LGS", 90]]);
    expect(pick(["LGS", 90], ["LGS", 24], ["LGS", 24])).toEqual([["LGS", 24], ["LGS", 24]]);
  });
  it("tür ayrılır, birkaç soruluk fark ayırmaz; benzeri yoksa son deneme kalır", () => {
    expect(pick(["TYT", 120], ["TYT", 118], ["AYT", 80])).toEqual([["TYT", 120], ["TYT", 118]]);
    expect(pick(["LGS", 90], ["LGS", 24])).toEqual([["LGS", 24]]);
    expect(pick()).toEqual([]);
  });
  it("soru sayısı aralığı", () => {
    expect([questionRange([90, 90]), questionRange([90, 88])]).toEqual(["90", "88–90"]);
  });
});

describe("deneme türü", () => {
  const base = { purpose: "EXAM", targetStudentId: null, courseId: null, personalization: null };
  it("alanlardan türü çıkarır; dönem ve çalışma kâğıdı önce gelir", () => {
    expect(examKind(base)).toBe("common");
    expect(examKind({ ...base, courseId: "c" })).toBe("course");
    expect(examKind({ ...base, targetStudentId: "s" })).toBe("individual");
    expect(examKind({ ...base, purpose: "WORKSHEET", courseId: "c" })).toBe("worksheet");
    expect(examKind({ ...base, personalization: { archived: false } })).toBe("period");
  });
  it("rapora giren deneme: ortak ve öğretmen sınavı", () => {
    expect(isReportedExam(base)).toBe(true);
    expect(isReportedExam({ ...base, courseId: "c" })).toBe(true);
    expect(isReportedExam({ ...base, targetStudentId: "s" })).toBe(false);
    expect(isReportedExam({ ...base, purpose: "WORKSHEET" })).toBe(false);
  });
  it("durum: kişisel denemede bütün kitapçıklar, ortak denemede ilk sonuç", () => {
    expect(examStatus({ purpose: "EXAM", personalization: null, resultCount: 0 })).toBe("pending");
    expect(examStatus({ purpose: "EXAM", personalization: null, resultCount: 1 })).toBe("graded");
    expect(examStatus({ purpose: "EXAM", personalization: { archived: false, booklets: 3, results: 2 }, resultCount: 2 })).toBe("pending");
    expect(examStatus({ purpose: "EXAM", personalization: { archived: false, booklets: 3, results: 3 }, resultCount: 3 })).toBe("graded");
    expect(examStatus({ purpose: "EXAM", personalization: { archived: true, booklets: 3, results: 3 }, resultCount: 3 })).toBe("archived");
    expect(examStatus({ purpose: "WORKSHEET", personalization: null, resultCount: 0 })).toBe("worksheet");
  });
});

describe("bölüm anahtarı", () => {
  it("iki tarafta kimlik varsa ad önemsiz", () => {
    expect(sectionIsSubject({ name: "Mat (yeni ad)", subjectId: "m" }, { id: "m", name: "Matematik" })).toBe(true);
    expect(sectionIsSubject({ name: "Matematik", subjectId: "m" }, { id: "f", name: "Matematik" })).toBe(false);
  });
  it("kimlik yoksa katalog adıyla eşler", () => {
    expect(sectionIsSubject({ name: "fen bilimleri" }, { id: "f", name: "Fen Bilimleri" })).toBe(true);
    expect(sectionIsSubject({ name: "Tarih" }, { name: "İslam Tarihi" })).toBe(false);
  });
});

describe("sonucu sütunlara hizalama", () => {
  it("bölümleri farklı denemelerde neti sıraya göre değil derse göre okur", () => {
    const a = [{ name: "Türkçe" }, { name: "Matematik" }];
    const b = [{ name: "Matematik" }, { name: "Fizik" }];
    const cols = sectionColumns([a, b]);
    expect(cols.map((c) => c.name)).toEqual(["Türkçe", "Matematik", "Fizik"]);
    expect(statsByColumn(cols, a, json(10, 20)).map((s) => s?.net ?? null)).toEqual([10, 20, null]);
    expect(statsByColumn(cols, b, json(30, 5)).map((s) => s?.net ?? null)).toEqual([null, 30, 5]);
  });
  it("adı değişen bölüm kimliğiyle aynı sütuna düşer", () => {
    const a = [{ name: "Matematik", subjectId: "m" }];
    const b = [{ name: "Mat. (deneme 2)", subjectId: "m" }];
    const cols = sectionColumns([a, b]);
    expect(cols).toHaveLength(1);
    expect(statsByColumn(cols, b, json(12))[0]?.net).toBe(12);
  });
  it("aynı denemede eş sayılan iki bölüm ayrı sütun kalır", () => {
    const a = [{ name: "Matematik" }, { name: "Temel Matematik" }];
    const cols = sectionColumns([a]);
    expect(cols).toHaveLength(2);
    expect(statsByColumn(cols, a, json(1, 2)).map((s) => s?.net)).toEqual([1, 2]);
    expect(columnIndex(cols, a, 1)).toBe(1);
  });
});
