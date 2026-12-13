import type { ImageLike } from "@/shared/omr/page-geometry";
import type { RecognizeDigit } from "./scan-digits";

export type ReadScore = { value: string; issue?: "faint" | "shape" | "confidence" | "position" | "range" };

export const luminance = (data: Uint8ClampedArray, i: number) => (data[i] * 2 + data[i + 1] * 5 + data[i + 2]) / 8;

function inkOf(image: ImageLike, from = 0, to = image.width) {
  const { data, height } = image;
  const width = to - from;
  const gray = new Uint8Array(width * height);
  const histogram = new Uint32Array(256);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    histogram[gray[y * width + x] = luminance(data, (y * image.width + from + x) * 4)]++;
  }
  let background = 255, count = 0;
  while (background > 0 && (count += histogram[background]) < gray.length * 0.35) background--;
  const unit = Math.max(85, background * 0.6);
  const ink = Float32Array.from(gray, (value) => Math.max(0, Math.min(1, (background - value) / unit)));
  return { ink, width, height, modelInkFloor: 27 / unit };
}

type Ink = ReturnType<typeof inkOf>;
const DARK = 0.35;

function digitBounds({ ink, width, height }: Ink, from: number, to: number, cutoff: number) {
  let x0 = to, x1 = from - 1, y0 = height, y1 = -1, count = 0;
  for (let y = 0; y < height; y++) for (let x = from; x < to; x++) {
    if (ink[y * width + x] < cutoff) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    count++;
  }
  return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1, count };
}

function readDigit(image: Ink, from: number, to: number, recognize: RecognizeDigit): ReadScore {
  const { ink, width, height, modelInkFloor } = image;
  const bounds = digitBounds(image, from, to, DARK);
  const minimumInk = Math.max(5, height * 0.18);
  if (bounds.count < minimumInk) {
    const faint = digitBounds(image, from, to, 0.15);
    return faint.count >= minimumInk && faint.height >= height * 0.2 ? { value: "", issue: "faint" } : { value: "" };
  }
  const { x: x0, y: y0, width: w, height: h } = bounds;
  if (h < height * 0.2 || w / h > 1.18) return { value: "", issue: "shape" };
  const scale = 20 / Math.max(w, h);
  const pixels = new Float32Array(28 * 28);
  let mass = 0, meanX = 0, meanY = 0;
  for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) {
    const u = Math.round(x0 + (x - (28 - w * scale) / 2) / scale);
    const v = Math.round(y0 + (y - (28 - h * scale) / 2) / scale);
    if (u < x0 || u >= x0 + w || v < y0 || v >= y0 + h) continue;
    const weight = ink[v * width + u];
    if (weight < modelInkFloor) continue;
    pixels[y * 28 + x] = weight;
    mass += weight; meanX += weight * x; meanY += weight * y;
  }
  if (!mass) return { value: "", issue: "shape" };
  const dx = Math.round(13.5 - meanX / mass), dy = Math.round(13.5 - meanY / mass);
  const centered = new Float32Array(pixels.length);
  for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) {
    if (x + dx >= 0 && x + dx < 28 && y + dy >= 0 && y + dy < 28) centered[(y + dy) * 28 + x + dx] = pixels[y * 28 + x];
  }
  const { digit, confidence } = recognize(centered);
  return confidence < 0.9 ? { value: String(digit), issue: "confidence" } : { value: String(digit) };
}

function checkedScore(parts: ReadScore[], max: number): ReadScore {
  const first = parts.findIndex((part) => part.value !== "");
  const last = parts.findLastIndex((part) => part.value !== "");
  if (first < 0) return parts.find((part) => part.issue) ?? { value: "" };
  const unreadable = parts.find((part) => part.issue && part.value === "");
  if (unreadable) return unreadable;
  if (parts.slice(first, last + 1).some((part) => part.value === "")) return { value: "", issue: "position" };
  const value = parts.map((part) => part.value).join("");
  if (Number(value) > max) return { value, issue: "range" };
  const issue = parts.find((part) => part.issue)?.issue;
  return issue ? { value, issue } : { value };
}

/** Kesik baskı çizgisi tek başına yeterli değildir. Çizginin her iki tarafında kalem izi aranır. */
function crossesDivider({ ink, width, height }: Ink, x: number, distance: number) {
  let reachable = Uint8Array.from({ length: height }, (_, y) => Number(ink[y * width + x - distance] >= DARK));
  for (let column = x - distance + 1; column <= x + distance; column++) {
    const next = Uint8Array.from(reachable, (_, y) => Number(
      ink[y * width + column] >= DARK && (reachable[y - 1] || reachable[y] || reachable[y + 1]),
    ));
    if (!next.some(Boolean)) return false;
    reachable = next;
  }
  return true;
}

export function readBoxScore(image: ImageLike, digits: number, inset: number, max: number, recognize: RecognizeDigit): ReadScore {
  const slot = image.width / digits;
  if (slot <= inset * 2) return { value: "", issue: "position" };
  const edges = Array.from({ length: digits + 1 }, (_, i) => Math.round(i * slot));
  const crossing = edges.slice(1, -1).some((edge) => {
    const margin = inset * 2;
    const band = inkOf(image, edge - margin, Math.min(image.width, edge + margin + 1));
    return crossesDivider(band, margin, inset);
  });
  if (crossing) return { value: "", issue: "position" };
  const parts = edges.slice(0, -1).map((edge, i) => {
    const band = inkOf(image, edge + inset, edges[i + 1] - inset);
    return readDigit(band, 0, band.width, recognize);
  });
  return checkedScore(parts, max);
}

export function readLegacyScore(image: ImageLike, max: number, recognize: RecognizeDigit): ReadScore {
  const ink = inkOf(image);
  const runs: [number, number][] = [];
  for (let x = 0; x < image.width; x++) {
    let count = 0;
    for (let y = 0; y < image.height; y++) if (ink.ink[y * image.width + x] >= DARK) count++;
    if (count < 2) continue;
    const last = runs.at(-1);
    if (last && x - last[1] <= 2) last[1] = x;
    else runs.push([x, x]);
  }
  if (!runs.length) return readDigit(ink, 0, image.width, recognize);
  if (runs.length > String(max).length) return { value: "", issue: "position" };
  return checkedScore(runs.map(([start, end]) => readDigit(ink, start, end + 1, recognize)), max);
}

export function readAttendance(markedFraction: number, scores: ReadScore[]) {
  const absent = markedFraction > 0.28 && scores.every(({ value, issue }) => value === "" && !issue);
  return { absent, attendanceReview: markedFraction > 0.08 && !absent };
}
