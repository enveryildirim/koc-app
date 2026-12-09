import { computeLayout, MARKERS, MARKER_SIZE, type FormSpec, type FormVersion } from "./layout";
import { applyH, homography } from "./page-geometry";
import { scanForm, type ImageLike, type ScanResult } from "./scan";

export type PhotoReaderReply = { scan: ScanResult } | { error: string };

export function readPhoto(image: ImageLike, spec: FormSpec) {
  const cache = new Map<FormVersion, ReturnType<typeof computeLayout>>();
  const scan = scanForm(image, (version) => {
    let layout = cache.get(version);
    if (!layout) cache.set(version, (layout = computeLayout({ ...spec, version })));
    return layout;
  });
  const [topLeft, topRight, bottomRight, bottomLeft] = scan.markers;
  const scale = Math.min(
    Math.hypot(topRight[0] - topLeft[0], topRight[1] - topLeft[1]) / (MARKERS[1][0] - MARKERS[0][0]),
    Math.hypot(bottomRight[0] - bottomLeft[0], bottomRight[1] - bottomLeft[1]) / (MARKERS[1][0] - MARKERS[0][0]),
    Math.hypot(bottomLeft[0] - topLeft[0], bottomLeft[1] - topLeft[1]) / (MARKERS[3][1] - MARKERS[0][1]),
    Math.hypot(bottomRight[0] - topRight[0], bottomRight[1] - topRight[1]) / (MARKERS[3][1] - MARKERS[0][1]),
  );
  if (scale < 2) throw new Error("Form görüntüde çok küçük. Kamerayı yaklaştırıp dört köşe de görünecek şekilde tekrar çekin.");
  // Çok bulanık veya kontrastsız karelerde baloncukların içi ölçülebilir görünse de konum güvenilir değildir.
  const matrix = homography(MARKERS, scan.markers);
  const gray = (x: number, y: number) => {
    const [px, py] = applyH(matrix, x, y).map(Math.round);
    if (px < 0 || py < 0 || px >= image.width || py >= image.height) return null;
    const index = (py * image.width + px) * 4;
    return 0.299 * image.data[index] + 0.587 * image.data[index + 1] + 0.114 * image.data[index + 2];
  };
  const edges = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const half = MARKER_SIZE / 2;
  const clearCorners = MARKERS.filter(([x, y]) => edges.some(([dx, dy]) => {
    const inside = gray(x + dx * (half - 1.5), y + dy * (half - 1.5));
    const outside = gray(x + dx * (half + 1.5), y + dy * (half + 1.5));
    return inside !== null && outside !== null && outside - inside >= 35;
  }));
  if (clearCorners.length < 3) throw new Error("Köşe işaretleri bulanık veya gölgede. Formu düz ve daha iyi ışıkta tekrar çekin.");
  return scan;
}
