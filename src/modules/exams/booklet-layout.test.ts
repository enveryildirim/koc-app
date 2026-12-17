import { describe, expect, it } from "vitest";
import { paginateBooklet, type LayoutItem } from "./booklet-layout";

const q = (n: number, heightPx: number, sectionIndex = 0): LayoutItem => ({
  id: `q-${n}`,
  kind: "question",
  heightPx,
  sectionIndex,
});

const sec = (s: number, heightPx = 30): LayoutItem => ({
  id: `s-${s}`,
  kind: "section",
  heightPx,
  sectionIndex: s,
});

describe("paginateBooklet", () => {
  it("soruları sol sütundan sağ sütuna, sonra yeni sayfaya taşır", () => {
    const res = paginateBooklet({
      pageHeightPx: 400,
      firstPageHeaderPx: 100, // ilk sayfa sütun sınırı = 300
      cols: 2,
      sectionBreaks: true,
      itemGapPx: 10,
      items: [q(1, 140), q(2, 140), q(3, 140), q(4, 140), q(5, 140)],
    });
    expect(res.pages).toHaveLength(2);
    expect(res.pages[0].columns[0].map((x) => x.id)).toEqual(["q-1", "q-2"]);
    expect(res.pages[0].columns[1].map((x) => x.id)).toEqual(["q-3", "q-4"]);
    expect(res.pages[1].columns[0].map((x) => x.id)).toEqual(["q-5"]);
    expect(res.orphanQuestionCount).toBe(1);
    expect(res.suggestFit).toBe(true);
  });

  it("bölüm başlığını sütun dibinde tek başına bırakmaz", () => {
    const res = paginateBooklet({
      pageHeightPx: 300,
      firstPageHeaderPx: 0,
      cols: 2,
      sectionBreaks: false,
      itemGapPx: 10,
      items: [q(1, 220), sec(1, 30), q(2, 100)],
    });
    expect(res.pages).toHaveLength(1);
    expect(res.pages[0].columns[0].map((x) => x.id)).toEqual(["q-1"]);
    expect(res.pages[0].columns[1].map((x) => x.id)).toEqual(["s-1", "q-2"]);
  });

  it("sectionBreaks açıkken ikinci bölümü yeni sayfadan başlatır", () => {
    const res = paginateBooklet({
      pageHeightPx: 400,
      firstPageHeaderPx: 50,
      cols: 2,
      sectionBreaks: true,
      itemGapPx: 10,
      items: [sec(0, 30), q(1, 100, 0), sec(1, 30), q(2, 100, 1)],
    });
    expect(res.pages).toHaveLength(2);
    expect(res.pages[0].columns[0].map((x) => x.id)).toEqual(["s-0", "q-1"]);
    expect(res.pages[1].columns[0].map((x) => x.id)).toEqual(["s-1", "q-2"]);
  });

  it("sütundan uzun soruda sonsuz döngüye girmez, boş sütuna tek başına koyar", () => {
    const res = paginateBooklet({
      pageHeightPx: 300,
      firstPageHeaderPx: 0,
      cols: 2,
      sectionBreaks: true,
      itemGapPx: 10,
      items: [q(1, 100), q(2, 450), q(3, 100)],
    });
    expect(res.pages).toHaveLength(2);
    expect(res.pages[0].columns[0].map((x) => x.id)).toEqual(["q-1"]);
    expect(res.pages[0].columns[1].map((x) => x.id)).toEqual(["q-2"]);
    expect(res.pages[1].columns[0].map((x) => x.id)).toEqual(["q-3"]);
  });
});
