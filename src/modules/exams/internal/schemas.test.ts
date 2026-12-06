import { describe, expect, it } from "vitest";
import { parse } from "@/shared/validation";
import { BankExamInput, bookletCountOf, ExamInput, ExamUpdateInput, ResultsInput } from "./schemas";

const error = (fn: () => unknown) => {
  try {
    fn();
    return null;
  } catch (e) {
    return (e as Error).message;
  }
};

describe("exams girdi şemaları", () => {
  it("tarih: gerçek gün olmalı, boş ise varsayılan", () => {
    expect(error(() => parse(ExamInput, { name: "D1", date: "2026-02-31" }))).toBe("Tarih geçersiz.");
    expect(error(() => parse(ExamInput, { name: "D1", date: "abc" }))).toBe("Tarih geçersiz.");
    expect(parse(ExamInput, { name: "D1", date: "" }).date).toBeUndefined();
    expect(parse(ExamInput, { name: "D1", date: "2026-03-02" }).date?.toISOString()).toBe("2026-03-02T00:00:00.000Z");
  });

  it("tür: yoksa SERBEST, bilinmiyorsa hata; ad zorunlu", () => {
    expect(parse(ExamInput, { name: " D1 " })).toMatchObject({ name: "D1", type: "SERBEST", courseId: null, readerFrom: null });
    expect(error(() => parse(ExamInput, { name: "D1", type: "XYZ" }))).toBe("Geçersiz sınav türü.");
    expect(error(() => parse(ExamInput, { name: "  " }))).toBe("Sınav adı gerekli.");
  });

  it("kitapçık sayısı: booklets 1–4, yoksa bookletB, o da yoksa varsayılan", () => {
    expect(error(() => parse(ExamInput, { name: "D1", booklets: 5 }))).toBe("Kitapçık sayısı 1 ile 4 arasında olmalı.");
    expect(bookletCountOf(parse(ExamInput, { name: "D1", booklets: "3" }), 2)).toBe(3);
    expect(bookletCountOf(parse(ExamInput, { name: "D1", bookletB: false }), 2)).toBe(1);
    expect(bookletCountOf(parse(ExamInput, { name: "D1", bookletB: true }), 4)).toBe(4);
    expect(bookletCountOf(parse(ExamInput, { name: "D1" }), 2)).toBe(2);
  });

  it("anahtar düzenleme: bölümler dizi olmalı, soru sayısı 1–120", () => {
    expect(error(() => parse(ExamUpdateInput, {}))).toBe("Geçersiz istek.");
    expect(error(() => parse(ExamUpdateInput, { sections: [{ name: "T", count: 0 }] }))).toBe("Bir bölümde 1 ile 120 arasında soru olabilir.");
    const b = parse(ExamUpdateInput, { name: "", sections: [{ name: " ", count: "20", keyA: "abc" }], wrongPer: 3 });
    expect(b.sections[0]).toMatchObject({ name: "Bölüm", count: 20, keyA: "abc" });
    expect(b.name).toBe("");
  });

  it("sonuç aktarımı: sheets ya da rows gerekli; satırlar gevşek okunur", () => {
    expect(error(() => parse(ResultsInput, {}))).toBe("Geçersiz istek.");
    const r = parse(ResultsInput, { rows: [{ studentNo: 123, answers: "AB" }, { booklet: "b" }] });
    expect(r.rows).toEqual([
      { studentNo: "123", booklet: "", answers: "AB" },
      { studentNo: "", booklet: "b" },
    ]);
  });

  it("havuzdan deneme: en az bir bölüm, amaç yoksa EXAM", () => {
    expect(error(() => parse(BankExamInput, { name: "D1", sections: [] }))).toBe("En az bir bölüm gerekli.");
    const b = parse(BankExamInput, { name: "D1", sections: [{ name: "", items: ["q1"] }, { name: "Mat" }] });
    expect(b.purpose).toBe("EXAM");
    expect(b.sections).toEqual([
      { name: "Bölüm", items: ["q1"] },
      { name: "Mat", items: [] },
    ]);
  });
});
