/** poc/engine/photo_quality.py'nin TypeScript port'u (1a-2: köşe kenar keskinliği). */
import { MARKERS, MARKER_SIZE } from "./layout";
import * as C from "./constants";
import { applyH, type ImageLike, type locatePage } from "./page-geometry";

export const MAX_PHOTO_DIM = 1800;
export const MOTION_BLUR = "Fotoğraf sarsıntılı. Telefonu sabit tutup tekrar çekin.";

export function pixelGray(image: ImageLike, x: number, y: number) {
  const px = Math.round(x);
  const py = Math.round(y);
  if (!Number.isFinite(px) || !Number.isFinite(py) || px < 0 || py < 0 || px >= image.width || py >= image.height) return null;
  const index = (py * image.width + px) * 4;
  return 0.299 * image.data[index] + 0.587 * image.data[index + 1] + 0.114 * image.data[index + 2];
}

/** Bilinear gri (poc/engine/photo_quality.py pixel_gray_bilinear karşılığı); görüntü dışı null. */
export function pixelGrayBilinear(image: ImageLike, x: number, y: number) {
  const W = image.width;
  const H = image.height;
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > W - 1 || y > H - 1) return null;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = x0 + 1 < W ? x0 + 1 : x0;
  const y1 = y0 + 1 < H ? y0 + 1 : y0;
  const fx = x - x0;
  const fy = y - y0;
  const d = image.data;
  const g = (yy: number, xx: number) => {
    const i = (yy * W + xx) * 4;
    return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  };
  const top = g(y0, x0) * (1 - fx) + g(y0, x1) * fx;
  const bot = g(y1, x0) * (1 - fx) + g(y1, x1) * fx;
  return top * (1 - fy) + bot * fy;
}

export function photoQualityHint(image: ImageLike, page: ReturnType<typeof locatePage>, minimumScale = C.MIN_SCALE_PX_PER_MM) {
  const edges = [[0, 1], [1, 2], [2, 3], [3, 0]];
  const aligned = page.markers.every(([x, y], index, corners) => {
    const [a, b] = corners[(index + 1) % 4];
    const [u, v] = corners[(index + 2) % 4];
    return (a - x) * (v - b) - (b - y) * (u - a) > 0;
  });
  if (!aligned) return "Köşeler hizalanamadı. Kamerayı kâğıdın üzerine hizalayıp dört köşeyi kadraja alın.";
  const scale = Math.min(...edges.map(([a, b]) => {
    const [x, y] = page.markers[a];
    const [u, v] = page.markers[b];
    return Math.hypot(x - u, y - v) / Math.hypot(MARKERS[a][0] - MARKERS[b][0], MARKERS[a][1] - MARKERS[b][1]);
  }));
  if (scale < minimumScale) return "Form görüntüde çok küçük. Kamerayı yaklaştırıp dört köşeyi kadraja alın.";

  const gray = (x: number, y: number) => pixelGray(image, ...applyH(page.matrix, x, y));
  const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const half = MARKER_SIZE / 2;
  const pOff = C.CORNER_PLATEAU_OFFSET_MM;
  const sOff = C.CORNER_EDGE_SHARP_OFFSET_MM;
  // Köşe net sayılır: plato kontrastı yeterli ve kenar keskin (bulanık köşe yanlış homografi verir).
  const clearCorners = MARKERS.filter(([x, y]) => directions.some(([dx, dy]) => {
    const ci = gray(x + dx * (half - pOff), y + dy * (half - pOff));
    const co = gray(x + dx * (half + pOff), y + dy * (half + pOff));
    const ei = gray(x + dx * (half - sOff), y + dy * (half - sOff));
    const eo = gray(x + dx * (half + sOff), y + dy * (half + sOff));
    return ci !== null && co !== null && ei !== null && eo !== null
      && co - ci >= C.CORNER_CONTRAST_MIN && (eo - ei) / (co - ci) >= C.CORNER_SHARPNESS_MIN;
  }));
  if (clearCorners.length < C.CORNER_MIN_CLEAR) return "Köşeler bulanık veya gölgede. Formu düz tutun ve ışığı iyileştirin.";

  // 1a-14a: her eksende (yatay ±x, dikey ±y) en keskin kenar; köşenin zayıf ekseni eşiği geçmeli.
  let sharpCorners = 0;
  for (const [x, y] of MARKERS) {
    const axisBest: number[] = [];
    for (const axisDirs of [[[-1, 0], [1, 0]], [[0, -1], [0, 1]]]) {
      let best = 0;
      for (const [dx, dy] of axisDirs) {
        const ci = gray(x + dx * (half - pOff), y + dy * (half - pOff));
        const co = gray(x + dx * (half + pOff), y + dy * (half + pOff));
        const ei = gray(x + dx * (half - sOff), y + dy * (half - sOff));
        const eo = gray(x + dx * (half + sOff), y + dy * (half + sOff));
        if (ci === null || co === null || ei === null || eo === null || co - ci < C.CORNER_CONTRAST_MIN) continue;
        const ratio = (eo - ei) / (co - ci);
        if (ratio > best) best = ratio;
      }
      axisBest.push(best);
    }
    if (Math.min(...axisBest) >= C.CORNER_AXIS_SHARPNESS_MIN) sharpCorners++;
  }
  return sharpCorners < C.CORNER_MIN_CLEAR ? MOTION_BLUR : null;
}
