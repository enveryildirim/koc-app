import { MARKERS } from "./layout";
import { applyH, homography } from "./page-geometry";

/** Formda "Ad Soyad" ve "Sınıf" satırı (mm); bütün form sürümlerinde bu alanın içindedir. */
export const NAME_AREA = { x: 20, y: 32, w: 142, h: 13 };

/**
 * Fotoğrafı form milimetresine taşıyan SVG matrisi [a b c d e f]; ad satırının üç köşesine göre kurulur.
 * Perspektifli çekimde yalnızca bu dar alanda doğrudur. Köşeler bozuksa null.
 */
export function nameAreaTransform(markers: [number, number][]): [number, number, number, number, number, number] | null {
  if (markers.length !== 4) return null;
  const h = homography(MARKERS, markers);
  const { x, y, w, h: height } = NAME_AREA;
  const [ox, oy] = applyH(h, x, y);
  const [rx, ry] = applyH(h, x + w, y);
  const [dx, dy] = applyH(h, x, y + height);
  // Fotoğraf pikseli = o + (mmX - x) * u + (mmY - y) * v; tersi alınır.
  const [ux, uy] = [(rx - ox) / w, (ry - oy) / w];
  const [vx, vy] = [(dx - ox) / height, (dy - oy) / height];
  const det = ux * vy - uy * vx;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-9) return null;
  const [a, b, c, d] = [vy / det, -uy / det, -vx / det, ux / det];
  return [a, b, c, d, x - a * ox - c * oy, y - b * ox - d * oy];
}
