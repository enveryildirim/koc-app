import { describe, expect, it } from "vitest";
import { AppError } from "@/shared/errors";
import { parse } from "@/shared/validation";
import { ImportInput, SaveSetInput, SetKeyInput } from "./schemas";

const message = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    return (e as AppError).message;
  }
  throw new Error("hata bekleniyordu");
};

describe("ImportInput", () => {
  it("Excel hücrelerini metne çevirir, kırpar ve uzun metni keser", () => {
    const r = parse(ImportInput, { rows: [{ subject: " Fizik ", grade: 9, topic: "x".repeat(130), weeks: "2" }] });
    expect(r.mode).toBe("replace");
    expect(r.rows[0]).toEqual({ subject: "Fizik", grade: "9", unit: "", topic: "x".repeat(120), code: "", outcome: "", weeks: 2 });
  });

  it("süre boşsa 1 hafta, mode yalnızca 'append' ise ekler", () => {
    const r = parse(ImportInput, { rows: [{ subject: "Fizik", grade: "9", topic: "Kuvvet" }], mode: "append" });
    expect(r.rows[0].weeks).toBe(1);
    expect(r.mode).toBe("append");
  });

  it("satır numarasıyla ilk hatalı satırı bildirir", () => {
    const rows = [{ subject: "Fizik", grade: "9", topic: "Kuvvet" }, { subject: "Fizik", grade: "9", topic: "" }, { subject: "", grade: "9", topic: "a" }];
    expect(message(() => parse(ImportInput, { rows }))).toBe("2. satır: konu boş.");
    expect(message(() => parse(ImportInput, { rows: [{ subject: "Fizik", grade: "9", topic: "a", weeks: 25 }] }))).toBe("1. satır: süre 1–20 hafta arası olmalı.");
  });

  it("boş liste reddedilir", () => {
    expect(message(() => parse(ImportInput, { rows: [] }))).toBe("İçe aktarılacak konu yok.");
    expect(message(() => parse(ImportInput, {}))).toBe("İçe aktarılacak konu yok.");
  });
});

describe("SaveSetInput", () => {
  it("satırların ders ve sınıfı setinkidir; boş liste kabul edilir", () => {
    const r = parse(SaveSetInput, { subject: "Fizik", grade: "9. sınıf", rows: [{ subject: "Başka", topic: "Kuvvet", weeks: 1 }] });
    expect(r.grade).toBe("9");
    expect(r.rows[0]).toMatchObject({ subject: "Fizik", grade: "9", topic: "Kuvvet" });
    expect(parse(SaveSetInput, { subject: "Fizik", grade: "9", rows: [] }).rows).toEqual([]);
  });

  it("set ve satır hataları", () => {
    expect(message(() => parse(SaveSetInput, { subject: "", grade: "9", rows: "x" }))).toBe("Ders ve sınıf gerekli.");
    expect(message(() => parse(SaveSetInput, { subject: "Fizik", grade: "9" }))).toBe("Geçersiz istek.");
    expect(message(() => parse(SaveSetInput, { subject: "Fizik", grade: "9", rows: [{ topic: " " }] }))).toBe("1. satır: konu boş.");
  });
});

describe("SetKeyInput", () => {
  it("sorgu parametresi yoksa reddedilir", () => {
    expect(message(() => parse(SetKeyInput, { subject: null, grade: null }))).toBe("Ders ve sınıf gerekli.");
    expect(parse(SetKeyInput, { subject: "Fizik", grade: "9" })).toEqual({ subject: "Fizik", grade: "9" });
  });
});
