import { describe, expect, it } from "vitest";
import { editPlan, fixSameWeek, formatPlan, parsePlan, planRows } from "./plan";

const SOURCE = [
  "# Kısa sûreler ve dualar",
  "Dua ve sûrelerin tekrarı",
  "Duhâ Sûresi aşağısı tekrarı | 2",
  "# Yâsîn-i Şerîf",
  "Yâsîn-i Şerîf 1. sahife ilk yarısı",
  "+ Tekrar",
  "#",
  "Ünitesiz konu | 3",
].join("\n");

const lines = () => parsePlan(SOURCE).lines;

describe("formatPlan", () => {
  it("parsePlan ile aynı planı verir", () => {
    const text = formatPlan(lines());
    expect(text).toBe(SOURCE);
    expect(parsePlan(text)).toEqual(parsePlan(SOURCE));
  });

  it("ünitesiz başlayan planda başlık yazmaz", () => {
    expect(formatPlan(parsePlan("A\nB | 2").lines)).toBe("A\nB | 2");
  });
});

describe("editPlan", () => {
  it("süreyi 1–20 arasında tutar", () => {
    expect(editPlan(lines(), { kind: "weeks", index: 0, delta: -1 })[0].weeks).toBe(1);
    expect(editPlan(lines(), { kind: "weeks", index: 1, delta: 1 })[1].weeks).toBe(3);
    expect(editPlan(lines(), { kind: "weeks", index: 4, delta: 30 })[4].weeks).toBe(20);
  });

  it("sırayı değiştirir, ünitesini korur", () => {
    const moved = editPlan(lines(), { kind: "move", index: 2, delta: -1 });
    expect(moved.map((l) => l.topic).slice(0, 3)).toEqual(["Dua ve sûrelerin tekrarı", "Yâsîn-i Şerîf 1. sahife ilk yarısı", "Duhâ Sûresi aşağısı tekrarı"]);
    expect(moved[1].unit).toBe("Yâsîn-i Şerîf");
    expect(editPlan(lines(), { kind: "move", index: 0, delta: -1 })).toEqual(lines());
  });

  it("ünitenin ilk konusu olan '+' satırını kendi haftasına alır", () => {
    // "+ Tekrar" ünitesinin tek öbür konusunun önüne geçerse ilk konu olur
    const moved = editPlan(lines(), { kind: "move", index: 3, delta: -1 });
    expect(moved[2]).toMatchObject({ topic: "Tekrar", sameWeek: false, weeks: 1 });
    expect(parsePlan(formatPlan(moved)).errors).toEqual([]);
  });

  it("aynı hafta işaretini açıp kapatır", () => {
    const on = editPlan(lines(), { kind: "sameWeek", index: 1 });
    expect(on[1]).toMatchObject({ sameWeek: true, weeks: 0 });
    expect(editPlan(on, { kind: "sameWeek", index: 1 })[1]).toMatchObject({ sameWeek: false, weeks: 1 });
    // Planın ilk konusu "+" olamaz
    expect(editPlan(lines(), { kind: "sameWeek", index: 0 })[0].sameWeek).toBe(false);
  });

  it("konu ekler ve kaldırır", () => {
    const added = editPlan(lines(), { kind: "add", line: { topic: " Yeni ", unit: "Yâsîn-i Şerîf", weeks: 2 }, at: 4 });
    expect(added[4]).toMatchObject({ topic: "Yeni", unit: "Yâsîn-i Şerîf", weeks: 2, sameWeek: false });
    expect(editPlan(lines(), { kind: "add", line: { topic: "  ", unit: "", weeks: 1 } })).toEqual(lines());
    expect(editPlan(lines(), { kind: "remove", index: 0 }).map((l) => l.topic)[0]).toBe("Duhâ Sûresi aşağısı tekrarı");
  });

  it("fixSameWeek geçerli satırlara dokunmaz", () => {
    expect(fixSameWeek(lines())).toEqual(lines());
  });
});

describe("planRows", () => {
  // Test ortamındaki Ezber · Seviye-2 planı: 14 Eylül 2026'da başlar, 16–20 Kasım tatil
  const plan = parsePlan(
    ["Dua | 1", "Duhâ | 2", "Y1a", "Y1b", "Y2a", "Y2b", "Y3a", "Y3b", "Genel tekrar", "+ Ara kontrol", "Y4a"].join("\n"),
  ).lines;
  const rows = planRows(plan, "2026-09-16", [{ start: "2026-11-16", end: "2026-11-20" }]);

  it("haftaları Pazartesi'den başlatır, tatil haftasını araya koyar", () => {
    expect(rows[0]).toMatchObject({ kind: "topic", week: "2026-09-14", from: 1, to: 1 });
    expect(rows[1]).toMatchObject({ kind: "topic", week: "2026-09-21", endWeek: "2026-09-28", from: 2, to: 3 });
    expect(rows[8]).toEqual({ kind: "holiday", week: "2026-11-16" });
    expect(rows[9]).toMatchObject({ kind: "topic", week: "2026-11-23", from: 10 });
  });

  it("birkaç haftalık konunun içine düşen tatili konudan sonra gösterir", () => {
    const inside = planRows(parsePlan("A\nB | 3\nC").lines, "2027-01-11", [{ start: "2027-01-25", end: "2027-01-29" }]);
    expect(inside.map((r) => (r.kind === "holiday" ? `tatil ${r.week}` : `${r.line.topic} ${r.from}-${r.to}`))).toEqual([
      "A 1-1",
      "B 2-4",
      "tatil 2027-01-25",
      "C 5-5",
    ]);
    expect(inside[1]).toMatchObject({ week: "2027-01-18", endWeek: "2027-02-08" });
  });

  it("aynı haftadaki konu önceki konunun haftasını ve numarasını paylaşır", () => {
    expect(rows[10]).toMatchObject({ kind: "topic", week: "2026-11-23", from: 10, to: 10 });
    expect(rows[11]).toMatchObject({ kind: "topic", week: "2026-11-30", from: 11 });
  });

  it("konu yoksa boş", () => {
    expect(planRows([], "2026-09-14", [])).toEqual([]);
  });
});
