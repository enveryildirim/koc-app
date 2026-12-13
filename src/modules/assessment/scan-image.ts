import jsQR from "jsqr";
import { applyH, homography, locatePage, type ImageLike } from "@/shared/omr/page-geometry";
import { PAGE_H, PAGE_W } from "@/shared/omr/layout";
import { ASSESSMENT_SCAN_PREFIX, scanColumns, scanRowY, SCAN_QR, SCAN_ROW_H, type AssessmentScanPage, type ScanBounds, type ScanStudent } from "./scan-layout";
import { loadDigitRecognizer } from "./scan-digits";
import { luminance, readAttendance, readBoxScore, readLegacyScore, type ReadScore } from "./scan-score";

type Criterion = { name: string; max: number };
export type ScanPoint = [number, number];
export type ReadAssessmentRow = { student: ScanStudent; absent: boolean; attendanceReview: boolean; scores: ReadScore[]; source: string; legacy: boolean };
export const SCAN_IMAGE_MAX = 2200;
const SCALE = 7;

function canvas(w: number, h: number) {
  const surface = document.createElement("canvas");
  surface.width = w;
  surface.height = h;
  const ctx = surface.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Fotoğraf işlenemedi.");
  return ctx;
}

export async function openScanPhoto(url: string) {
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    throw new Error("Fotoğraf açılamadı. JPG veya PNG biçiminde tekrar deneyin.");
  }
  const ratio = Math.min(1, SCAN_IMAGE_MAX / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.round(img.naturalWidth * ratio);
  const height = Math.round(img.naturalHeight * ratio);
  const ctx = canvas(width, height);
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height);
}

function warp(image: ImageLike, matrix: number[], unitsWide: number, unitsHigh: number, width: number, height: number) {
  const ctx = canvas(width, height);
  const out = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const [u, v] = applyH(matrix, x * unitsWide / width, y * unitsHigh / height);
    const sx = Math.round(u), sy = Math.round(v);
    const from = 4 * (sy * image.width + sx), to = 4 * (y * width + x);
    const inside = sx >= 0 && sy >= 0 && sx < image.width && sy < image.height;
    out.data[to] = inside ? image.data[from] : 255;
    out.data[to + 1] = inside ? image.data[from + 1] : 255;
    out.data[to + 2] = inside ? image.data[from + 2] : 255;
    out.data[to + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  return ctx;
}

const imageCode = (image: ImageLike) => jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" })?.data;
const asPixels = ({ x, y, width, height }: ScanBounds): ScanBounds => ({ x: Math.round(x * SCALE), y: Math.round(y * SCALE), width: Math.round(width * SCALE), height: Math.round(height * SCALE) });

function crop(ctx: CanvasRenderingContext2D, { x, y, width, height }: ScanBounds) {
  return ctx.getImageData(x, y, width, height);
}

function preview(ctx: CanvasRenderingContext2D, { x, y, width, height }: ScanBounds) {
  const out = canvas(Math.min(width, 900), Math.round(height * Math.min(1, 900 / width)));
  out.drawImage(ctx.canvas, x, y, width, height, 0, 0, out.canvas.width, out.canvas.height);
  return out.canvas.toDataURL("image/jpeg", 0.75);
}

export type MarkedAssessmentScan = { page: number; rows: ReadAssessmentRow[] };

export async function readMarkedAssessment(photo: ImageLike, pages: AssessmentScanPage[], criteria: Criterion[]): Promise<MarkedAssessmentScan | null> {
  const directCode = imageCode(photo);
  let location: ReturnType<typeof locatePage>;
  try {
    location = locatePage(photo);
  } catch (error) {
    if (directCode?.startsWith(ASSESSMENT_SCAN_PREFIX)) throw error;
    return null;
  }
  if (!location.oriented) {
    if (directCode?.startsWith(ASSESSMENT_SCAN_PREFIX)) throw new Error("Cetvelin yön işareti okunamadı. Dört köşe ve çevresi görünecek şekilde tekrar çekin.");
    return null;
  }
  const flat = warp(photo, location.matrix, PAGE_W, PAGE_H, PAGE_W * SCALE, PAGE_H * SCALE);
  const qr = asPixels({ x: SCAN_QR.x - 1, y: SCAN_QR.y - 1, width: SCAN_QR.size + 2, height: SCAN_QR.size + 2 });
  const alignedCode = imageCode(crop(flat, qr));
  const code = alignedCode ?? directCode;
  if (!code?.startsWith(ASSESSMENT_SCAN_PREFIX)) return null;
  if (!alignedCode || directCode?.startsWith(ASSESSMENT_SCAN_PREFIX) && directCode !== alignedCode) {
    throw new Error("QR kod cetvelle hizalanamadı. Sayfayı tek başına ve dört köşesi görünür şekilde çekin.");
  }
  const page = pages.findIndex((candidate) => candidate.code === code);
  if (page < 0) throw new Error("Bu cetvel seçili değerlendirmeye veya güncel öğrenci sırasına ait değil. Değerlendirmeyi kontrol edin ya da güncel cetveli yazdırın.");
  const recognize = await loadDigitRecognizer();
  const { number, absent, scores } = scanColumns(criteria);
  const rows = pages[page].students.map((student, row) => {
    const y = scanRowY(row);
    const g = crop(flat, asPixels({ x: absent.x + absent.width / 2 - 1.55, y: y + SCAN_ROW_H / 2 - 1.55, width: 3.1, height: 3.1 }));
    const margin = crop(flat, asPixels({ x: absent.x + 0.8, y: y + 0.8, width: 1.2, height: SCAN_ROW_H - 1.6 }));
    let paper = 0, marks = 0;
    for (let i = 0; i < margin.data.length; i += 4) paper = Math.max(paper, luminance(margin.data, i));
    for (let i = 0; i < g.data.length; i += 4) if (luminance(g.data, i) < paper - 40) marks++;
    const filled = marks / (g.width * g.height);
    const found = scores.map((col) => readBoxScore(
      crop(flat, asPixels({ x: col.x, y: y + 0.65, width: col.width, height: SCAN_ROW_H - 1.3 })),
      col.digits, Math.round(0.65 * SCALE), col.max, recognize,
    ));
    return { student, ...readAttendance(filled, found), scores: found, legacy: false,
      source: preview(flat, asPixels({ x: number.x, y, width: 170, height: SCAN_ROW_H })) };
  });
  return { page: page + 1, rows };
}

function tableLines(image: ImageLike, vertical: boolean) {
  const count = vertical ? image.width : image.height;
  const length = vertical ? image.height : image.width;
  const strengths = Array.from({ length: count }, (_, i) => {
    let black = 0;
    for (let j = 1; j < length - 1; j += 2) {
      const pixel = vertical ? j * image.width + i : i * image.width + j;
      if (luminance(image.data, 4 * pixel) < 167) black++;
    }
    return black / Math.ceil(length / 2);
  });
  const lines: number[] = [];
  for (let i = 0; i < strengths.length; i++) {
    if (strengths[i] < 0.52) continue;
    let best = i;
    while (i + 1 < strengths.length && strengths[i + 1] >= 0.52) {
      if (strengths[++i] > strengths[best]) best = i;
    }
    const previous = lines.at(-1);
    if (previous === undefined || best - previous > 5) lines.push(best);
  }
  return [0, ...lines.filter((position) => position > 8 && position < count - 9), count - 1];
}

/** İşaretsiz eski formlarda kullanıcı tabloyu ve ilk öğrenci sırasını belirtir. */
export async function readLegacyAssessment(photo: ImageLike, corners: ScanPoint[], criteria: Criterion[], students: ScanStudent[], offset: number) {
  if (imageCode(photo)?.startsWith(ASSESSMENT_SCAN_PREFIX)) throw new Error("Bu formda QR kod var. Okutulabilir cetvel seçeneğini kullanın.");
  const cross = (a: ScanPoint, b: ScanPoint, c: ScanPoint) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (corners.length !== 4 || corners.some((a, i) => cross(a, corners[(i + 1) % 4], corners[(i + 2) % 4]) <= 500)) {
    throw new Error("Tablonun köşelerini sol üstten başlayarak saat yönünde seçin.");
  }
  const length = (a: ScanPoint, b: ScanPoint) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const width = 1150;
  const height = Math.round(width * (length(corners[0], corners[3]) + length(corners[1], corners[2])) / (length(corners[0], corners[1]) + length(corners[2], corners[3])));
  if (height < 40 || height > 2200) throw new Error("Tablonun köşeleri birbirine çok yakın. Fotoğrafı ve köşe seçimini kontrol edin.");
  const flat = warp(photo, homography([[0, 0], [width, 0], [width, height], [0, height]], corners), width, height, width, height);
  const data = flat.getImageData(0, 0, width, height);
  const x = tableLines(data, true), y = tableLines(data, false);
  const count = y.length - 2;
  if (x.length !== criteria.length + 6 || count < 1 || count > students.length - offset || y.some((line, i) => i > 0 && line - y[i - 1] < 16)) {
    throw new Error("Tablo satırları ve sütunları doğrulanamadı. Başlık dâhil tablonun tam köşelerini ve ilk öğrenci sırasını kontrol edin.");
  }
  const recognize = await loadDigitRecognizer();
  return students.slice(offset, offset + count).map((student, i): ReadAssessmentRow => {
    const top = y[i + 1], bottom = y[i + 2];
    const pad = 3;
    return { student, absent: false, attendanceReview: false, legacy: true, source: preview(flat, { x: 0, y: top, width, height: bottom - top }),
      scores: criteria.map((criterion, j) => readLegacyScore(crop(flat, { x: x[j + 3] + pad, y: top + pad, width: x[j + 4] - x[j + 3] - pad * 2, height: bottom - top - pad * 2 }), criterion.max, recognize)) };
  });
}
