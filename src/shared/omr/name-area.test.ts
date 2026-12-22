import { describe, expect, it } from "vitest";
import { MARKERS } from "./layout";
import { NAME_AREA, nameAreaTransform } from "./name-area";
import { applyH, homography } from "./page-geometry";

/** Verilen köşelerle çekilmiş fotoğrafta ad satırının köşesi formdaki yerine dönüyor mu (mm)? */
function errors(markers: [number, number][]) {
  const [a, b, c, d, e, f] = nameAreaTransform(markers) ?? Array<number>(6).fill(Number.NaN);
  const h = homography(MARKERS, markers);
  const { x, y, w, h: height } = NAME_AREA;
  return [[x, y], [x + w, y], [x, y + height], [x + w, y + height], [x + w / 2, y + height / 2]].map(([mx, my]) => {
    const [px, py] = applyH(h, mx, my);
    return Math.hypot(a * px + c * py + e - mx, b * px + d * py + f - my);
  });
}

describe("ad satırının fotoğraftaki yeri", () => {
  it("düz, ters ve perspektifli çekimde ad satırını bulur", () => {
    const flat = MARKERS.map(([x, y]): [number, number] => [x * 6 + 40, y * 6 + 25]);
    expect(Math.max(...errors(flat))).toBeLessThan(0.01);
    const upsideDown = MARKERS.map(([x, y]): [number, number] => [1300 - x * 6, 1850 - y * 6]);
    expect(Math.max(...errors(upsideDown))).toBeLessThan(0.01);
    const tilted: [number, number][] = [[210, 130], [1010, 160], [1190, 1660], [60, 1600]];
    expect(Math.max(...errors(tilted))).toBeLessThan(2.5);
  });

  it("köşeler bozuksa çizmez", () => {
    expect(nameAreaTransform([])).toBeNull();
    expect(nameAreaTransform([[5, 5], [5, 5], [5, 5], [5, 5]])).toBeNull();
  });
});
