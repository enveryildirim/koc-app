import { describe, expect, it } from "vitest";
import { printMediaText, unitsNeedingBlank } from "./duplex";

describe("printMediaText", () => {
  it("baskı kuralını açar, ekran kuralını kapatır", () => {
    expect(printMediaText("print")).toBe("all");
    expect(printMediaText("screen")).toBe("not all");
    expect(printMediaText("not print")).toBe("not all");
  });
  it("genişlik kırılımlarını A4'e göre sabitler", () => {
    expect(printMediaText("(width >= 40rem)")).toBe("(min-width: 0px)");
    expect(printMediaText("(width >= 64rem)")).toBe("(max-width: 0px)");
    expect(printMediaText("(max-width: 639px)")).toBe("(max-width: 0px)");
    expect(printMediaText("print and (min-width: 640px)")).toBe("all and (min-width: 0px)");
  });
  it("ilgisiz sorguya dokunmaz", () => {
    expect(printMediaText("(hover: hover)")).toBe("(hover: hover)");
  });
});

describe("unitsNeedingBlank", () => {
  it("tek sayfada biten her birimin arkasını boş bırakır, sonuncusu hariç", () => {
    expect(unitsNeedingBlank([1, 2, 3, 1])).toEqual([0, 2]);
    expect(unitsNeedingBlank([1])).toEqual([]);
    expect(unitsNeedingBlank([])).toEqual([]);
  });
});
