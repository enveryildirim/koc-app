import { describe, expect, it } from "vitest";
import { answeredCount, pasteKey } from "./key-text";

const K = "ABCDEABCDE";
const each = (f: (x: string, i: number) => string, sep: string) => [...K].map(f).join(sep);

describe("pasteKey", () => {
  it.each([
    ["bitişik", K],
    ["küçük harf", K.toLowerCase()],
    ["boşluklu", each((x) => x, " ")],
    ["beşli gruplar", "ABCDE ABCDE"],
    ["1-A 2-B", each((x, i) => `${i + 1}-${x}`, " ")],
    ["1A2B", each((x, i) => `${i + 1}${x}`, "")],
    ["alt alta 1. A", each((x, i) => `${i + 1}. ${x}`, "\n")],
    ["Excel sütunu", each((x) => x, "\r\n") + "\r\n"],
    ["Excel satırı", each((x) => x, "\t")],
    ["numara ve cevap sütunu", each((x, i) => `${i + 1}\t${x}`, "\n")],
    ["numara satırı, cevap satırı", `${each((_, i) => String(i + 1), "\t")}\n${each((x) => x, "\t")}`],
    ["iki sütunlu liste", [0, 1, 2, 3, 4].map((i) => `${i + 1} ${K[i]}\t${i + 6} ${K[i + 5]}`).join("\n")],
    ["başlıklı", `Cevap anahtarı: ${each((x) => x, " ")}`],
    ["kitapçık başlıklı", `A kitapçığı\n${each((x) => x, " ")}`],
    ["önceki bölümden devam eden numara", each((x, i) => `${i + 41}-${x}`, " ")],
  ])("%s", (_, text) => expect(pasteKey("", text, 10)).toEqual({ key: K }));

  it("iptal edilen soru ? olur, sıra kaymaz", () => {
    expect(pasteKey("", "1-A 2-İptal 3-C", 3)).toEqual({ key: "A?C" });
    expect(pasteKey("", "A ? C", 3)).toEqual({ key: "A?C" });
  });

  it("elle boş bırakılmış soru kopyalanınca yerinde kalır", () => {
    expect(pasteKey("", "AB DE", 5)).toEqual({ key: "AB DE" });
  });

  it("numaralı parça kendi sorusuna yazılır, girilmişler kalır", () => {
    expect(pasteKey("ABC", "5-E", 5)).toEqual({ key: "ABC E" });
  });

  it("numarasız parça imlecin olduğu yere eklenir", () => {
    expect(pasteKey("ABC", "D E", 5, 3, 3)).toEqual({ key: "ABCDE" });
  });

  it.each([
    ["fazla cevap", "ABCDEA"],
    ["araya karışan yazı", "A B X D E"],
    ["aralık dışı numara", "1-A 9-B"],
    ["yinelenen numara", "1-A 2-B 1-C"],
    ["numarası eksik cevap", "1-A 2- 3-C"],
    ["anahtar olmayan metin", "merhaba"],
  ])("%s tahmin edilmez", (_, text) => expect(pasteKey("", text, 5)).toHaveProperty("error"));

  it("offset verildiğinde hem sürekli numaraları hem 1'den başlayan harici anahtarı işler", () => {
    expect(pasteKey("AAAAA", "6-C 8-B", 5, 0, 5, 5)).toEqual({ key: "CABAA" });
    expect(pasteKey("AAAAA", "6-C 7-D 8-B 9-A 10-E", 5, 0, 5, 5)).toEqual({ key: "CDBAE" });
    expect(pasteKey("AAAAA", "1-D 2-E", 5, 0, 5, 5)).toEqual({ key: "DEAAA" });
    const outOfRange = pasteKey("", "6-A 12-B", 5, 0, 0, 5);
    expect(outOfRange).toHaveProperty("error");
    if ("error" in outOfRange) expect(outOfRange.error).toMatch(/6–10/);
  });
});

it("boşluk cevap sayılmaz", () => expect(answeredCount("A B ?")).toBe(3));
