import { describe, expect, it } from "vitest";
import { AppError } from "./errors";
import { field, parse, z } from "./validation";

const fails = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    expect((e as AppError).kind).toBe("invalid");
    return (e as AppError).message;
  }
  throw new Error("hata bekleniyordu");
};

describe("parse", () => {
  const schema = z.object({ name: field.text(20, "Ad girin."), count: z.number() });

  it("geçerli girdiyi tipli veriye çevirir (metin kırpılır)", () => {
    expect(parse(schema, { name: "  Ali ", count: 2 })).toEqual({ name: "Ali", count: 2 });
  });

  it("şemadaki Türkçe iletiyi kullanır", () => {
    expect(fails(() => parse(schema, { name: "   ", count: 1 }))).toBe("Ad girin.");
    expect(fails(() => parse(schema, { count: 1 }))).toBe("Ad girin.");
  });

  it("ileti yazılmamış alanda alan adıyla genel ileti üretir", () => {
    expect(fails(() => parse(schema, { name: "Ali", count: "x" }))).toBe("Geçersiz değer: count.");
    expect(fails(() => parse(schema, null))).toBe("Gönderilen veri geçersiz.");
  });
});

describe("field", () => {
  it("optText: yok / null → boş metin", () => {
    const s = z.object({ note: field.optText(10) });
    expect(parse(s, {})).toEqual({ note: "" });
    expect(parse(s, { note: null })).toEqual({ note: "" });
    expect(parse(s, { note: " x " })).toEqual({ note: "x" });
    expect(fails(() => parse(s, { note: "x".repeat(11) }))).toBe("En fazla 10 karakter girin.");
  });

  it("optId: boş metin ve null → null", () => {
    const s = field.optId();
    expect(parse(s, "")).toBeNull();
    expect(parse(s, null)).toBeNull();
    expect(parse(s, undefined)).toBeNull();
    expect(parse(s, "abc")).toBe("abc");
  });

  it("ymd: biçim ve gerçek gün", () => {
    const s = field.ymd();
    expect(parse(s, "2026-02-28")).toBe("2026-02-28");
    expect(fails(() => parse(s, "2026-02-30"))).toBe("Geçerli bir tarih girin.");
    expect(fails(() => parse(s, "28.02.2026"))).toBe("Geçerli bir tarih girin.");
    expect(fails(() => parse(s, 20260228))).toBe("Geçerli bir tarih girin.");
  });

  it("int: metin sayıyı kabul eder, aralık dışını reddeder", () => {
    const s = field.int(1, 5, "1–5 arası girin.");
    expect(parse(s, "3")).toBe(3);
    expect(fails(() => parse(s, 9))).toBe("1–5 arası girin.");
    expect(fails(() => parse(s, 2.5))).toBe("1–5 arası girin.");
  });

  it("ids: boş liste reddedilir, yinelenenler atılır", () => {
    const s = field.ids("Soru seçin.");
    expect(parse(s, ["a", "b", "a"])).toEqual(["a", "b"]);
    expect(fails(() => parse(s, []))).toBe("Soru seçin.");
    expect(fails(() => parse(s, undefined))).toBe("Soru seçin.");
  });
});
