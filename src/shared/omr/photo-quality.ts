import { MARKERS, MARKER_SIZE } from "./layout";
import { applyH, type ImageLike, type locatePage } from "./page-geometry";

export const MAX_PHOTO_DIM = 1800;

export function pixelGray(image: ImageLike, x: number, y: number) {
  const px = Math.round(x);
  const py = Math.round(y);
  if (!Number.isFinite(px) || !Number.isFinite(py) || px < 0 || py < 0 || px >= image.width || py >= image.height) return null;
  const index = (py * image.width + px) * 4;
  return 0.299 * image.data[index] + 0.587 * image.data[index + 1] + 0.114 * image.data[index + 2];
}

export function photoQualityHint(image: ImageLike, page: ReturnType<typeof locatePage>, minimumScale = 2) {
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
  const clearCorners = MARKERS.filter(([x, y]) => directions.some(([dx, dy]) => {
    const inside = gray(x + dx * (half - 1.5), y + dy * (half - 1.5));
    const outside = gray(x + dx * (half + 1.5), y + dy * (half + 1.5));
    return inside !== null && outside !== null && outside - inside >= 35;
  }));
  return clearCorners.length < 3 ? "Köşeler bulanık veya gölgede. Formu düz tutun ve ışığı iyileştirin." : null;
}
