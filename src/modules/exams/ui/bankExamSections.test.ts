import { describe, expect, it } from "vitest";
import { initSections, sectionsReducer, type SectionsState } from "./bankExamSections";

const st = (secs: [string, string[]][], active = 0): SectionsState => ({ secs: secs.map(([name, items]) => ({ name, target: 0, items })), active });
const items = (s: SectionsState) => s.secs.map((x) => x.items);

describe("initSections", () => {
  it("serbest şablon, hazır seçim ilk bölüme", () => {
    const s = initSections({ preset: { items: ["a", "b"] } });
    expect(s.active).toBe(0);
    expect(s.secs[0].items).toEqual(["a", "b"]);
    expect(s.secs[0].target).toBe(0);
  });
  it("hazır seçim bölümlerle gelirse ders bölümlerini korur", () => {
    const s = initSections({ preset: { items: ["a", "b", "c"], sections: [{ name: "İlmihal", items: ["a", "c"] }, { name: "Tecvid", items: ["b"] }] } });
    expect(s.active).toBe(0);
    expect(s.secs).toEqual([
      { name: "İlmihal", target: 0, items: ["a", "c"] },
      { name: "Tecvid", target: 0, items: ["b"] },
    ]);
  });
  it("düzenlemede bölümler ve şablon hedefleri", () => {
    const s = initSections({ edit: { type: "LGS", sections: [{ name: "Türkçe", items: ["x"] }] } });
    expect(s.secs).toHaveLength(1);
    expect(s.secs[0]).toMatchObject({ name: "Türkçe", items: ["x"] });
    expect(s.secs[0].target).toBeGreaterThan(0);
  });
});

describe("sectionsReducer", () => {
  it("etkin bölüme ekler, bölümde olanı tekrar eklemez", () => {
    const s = sectionsReducer(st([["A", ["1"]], ["B", []]], 1), { type: "add", ids: ["2", "3"] });
    expect(items(sectionsReducer(s, { type: "add", ids: ["2", "4"] }))).toEqual([["1"], ["2", "3", "4"]]);
  });
  it("özel denemede ders bölümlerini açar ve elle eklenen soruları korur", () => {
    const s = sectionsReducer(st([["Genel", []]]), { type: "addCourseSections", additions: [{ name: "Matematik", ids: ["1"] }, { name: "Türkçe", ids: ["2"] }] });
    const next = sectionsReducer(s, { type: "addCourseSections", additions: [{ name: "Türkçe", ids: ["1", "3"] }] });
    expect(next.secs.map((s) => s.name)).toEqual(["Matematik", "Türkçe"]);
    expect(items(next)).toEqual([["1"], ["2", "3"]]);
    expect(next.active).toBe(1);
  });
  it("çıkarma bütün bölümlerden", () => {
    expect(items(sectionsReducer(st([["A", ["1", "2"]], ["B", ["2"]]]), { type: "remove", id: "2" }))).toEqual([["1"], []]);
  });
  it("taşıma; sınır dışında değişmez", () => {
    const s = st([["A", ["1", "2", "3"]]]);
    expect(items(sectionsReducer(s, { type: "move", index: 0, delta: 1 }))).toEqual([["2", "1", "3"]]);
    expect(items(sectionsReducer(s, { type: "move", index: 0, delta: -1 }))).toEqual([["1", "2", "3"]]);
    expect(items(sectionsReducer(s, { type: "move", index: 2, delta: 1 }))).toEqual([["1", "2", "3"]]);
  });
  it("ad değiştirme, boşaltma ve yeniden sıralama yalnız etkin bölümde", () => {
    const s = st([["A", ["1", "2"]], ["B", ["3", "4"]]], 1);
    expect(sectionsReducer(s, { type: "rename", name: "C" }).secs.map((x) => x.name)).toEqual(["A", "C"]);
    expect(items(sectionsReducer(s, { type: "clear" }))).toEqual([["1", "2"], []]);
    expect(items(sectionsReducer(s, { type: "reorder", reorder: (l) => [...l].reverse() }))).toEqual([["1", "2"], ["4", "3"]]);
  });
  it("yeni bölüm: dersin adı ya da Bölüm N; yeni bölüm etkin olur", () => {
    const s = st([["Matematik", []]]);
    expect(sectionsReducer(s, { type: "addSection", subject: "Türkçe" })).toMatchObject({ active: 1, secs: [{ name: "Matematik" }, { name: "Türkçe", target: 0, items: [] }] });
    expect(sectionsReducer(s, { type: "addSection", subject: "Matematik" }).secs[1].name).toBe("Bölüm 2");
    expect(sectionsReducer(s, { type: "addSection", subject: "" }).secs[1].name).toBe("Bölüm 2");
  });
  it("bölüm silme ilk bölüme döner", () => {
    expect(sectionsReducer(st([["A", []], ["B", []], ["C", []]], 1), { type: "deleteSection" })).toMatchObject({ active: 0, secs: [{ name: "A" }, { name: "C" }] });
  });
  it("tür değişince bölümler şablondan, sorular sıfır", () => {
    const s = sectionsReducer(st([["A", ["1"]], ["B", ["2"]]], 1), { type: "changeType", examType: "LGS" });
    expect(s.active).toBe(0);
    expect(s.secs.length).toBeGreaterThan(1);
    expect(s.secs.every((x) => x.items.length === 0 && x.target > 0)).toBe(true);
  });
  it("seçim etkin bölümü değiştirir", () => {
    expect(sectionsReducer(st([["A", []], ["B", []]]), { type: "select", index: 1 }).active).toBe(1);
  });
});
