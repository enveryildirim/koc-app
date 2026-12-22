import { describe, expect, it } from "vitest";
import { chosenClasses, classProgress, progressText, type ScanClass } from "./roster";

const cls = (id: string, nos: string[]): ScanClass => ({ id, name: id, students: nos.map((no) => ({ no, name: `Öğrenci ${no}` })) });
const A = cls("10-A", ["1", "2", "3", "4"]);
const B = cls("10-B", ["11", "12", "13"]);
const chosen = (classes: ScanClass[], scanned: string[], choice: Record<string, boolean> = {}) => chosenClasses(classes, new Set(scanned), choice).map((c) => c.id);

describe("okutma listesi: sınıf durumu", () => {
  it("formu okunmayan öğrencileri eksik gösterir", () => {
    const progress = classProgress([A, B], new Set(["1", "2", "3", "11", "12", "13", "99"]));
    expect(progress.map((c) => c.missing.map(({ no }) => no))).toEqual([["4"], []]);
    expect(progressText(progress)).toBe("6 / 7 okutuldu · 1 eksik");
    expect(progressText(progress.slice(1))).toBe("3 / 3 okutuldu");
  });

  it("formu okutulan sınıf kendiliğinden gelir, yanlış eşleşen tek form başka sınıfı getirmez", () => {
    expect(chosen([A, B], [])).toEqual([]);
    expect(chosen([A, B], ["1"])).toEqual(["10-A"]);
    expect(chosen([A, B], ["1", "2", "11"])).toEqual(["10-A"]);
    expect(chosen([A, B], ["1", "2", "3", "11", "12"])).toEqual(["10-A", "10-B"]);
  });

  it("tek sınıflı sınavda sınıf baştan gelir; öğretmenin seçimi hepsinden önceliklidir", () => {
    expect(chosen([B], [])).toEqual(["10-B"]);
    expect(chosen([A, B], ["11", "12"], { "10-A": true, "10-B": false })).toEqual(["10-A"]);
    expect(chosen([], ["1"])).toEqual([]);
  });
});
