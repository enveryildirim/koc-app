import { splitPasted } from "./paste";
import type { Crop } from "./types";
import type { QuestionContent } from "./written";

type Viewport = { transform: number[]; width: number; height: number };
type PdfTextItem = { str: string; dir: string; transform: number[]; width: number; height: number; fontName: string };
type TextBox = { text: string; dir: string; left: number; right: number; baseline: number; height: number };

/** Sayfadaki metin parçalarını, ekrandaki kesim kutusunun koordinatlarıyla eşleştirir. */
export function textInPdfCrop(items: readonly (PdfTextItem | { type: string })[], styles: Record<string, { ascent?: number; descent?: number }>, viewport: Viewport, crop: Crop) {
  const [a, b, c, d, offsetX, offsetY] = viewport.transform;
  const scale = Math.hypot(a, b);
  const region = { left: crop.x * viewport.width, right: (crop.x + crop.w) * viewport.width, top: crop.y * viewport.height, bottom: (crop.y + crop.h) * viewport.height };
  const boxes: TextBox[] = [];
  let clipped = false;

  for (const item of items) {
    if (!("str" in item) || !item.str.trim()) continue;
    const [i, j, k, l, x, y] = item.transform;
    const px = a * x + c * y + offsetX;
    const py = b * x + d * y + offsetY;
    const along = [a * i + c * j, b * i + d * j];
    const vertical = [a * k + c * l, b * k + d * l];
    const run = Math.hypot(...along);
    const rise = Math.hypot(...vertical);
    if (!run || !rise || !item.width || !item.height) continue;
    const height = item.height * scale;
    const width = item.width * scale;
    const ascent = styles[item.fontName]?.ascent ?? 0.8;
    const descent = styles[item.fontName]?.descent ?? -0.2;
    const corners = [0, width].flatMap((dx) => [height * descent, height * ascent].map((dy) => [
      px + dx * along[0] / run + dy * vertical[0] / rise,
      py + dx * along[1] / run + dy * vertical[1] / rise,
    ]));
    const left = Math.min(...corners.map(([u]) => u));
    const right = Math.max(...corners.map(([u]) => u));
    const top = Math.min(...corners.map(([, v]) => v));
    const bottom = Math.max(...corners.map(([, v]) => v));
    const overlapX = Math.min(region.right, right) - Math.max(region.left, left);
    const overlapY = Math.min(region.bottom, bottom) - Math.max(region.top, top);
    if (overlapX <= 0 || overlapY <= 0) continue;
    if (overlapX < (right - left) * 0.85 || overlapY < (bottom - top) * 0.65) {
      clipped = true;
      continue;
    }
    boxes.push({ text: item.str, dir: item.dir, left, right, baseline: py, height });
  }

  const lines: TextBox[][] = [];
  for (const box of boxes.sort((p, q) => p.baseline - q.baseline || p.left - q.left)) {
    const line = lines.at(-1);
    const anchor = line?.[0];
    if (anchor && Math.abs(box.baseline - anchor.baseline) <= Math.max(box.height, anchor.height) * 0.42) line.push(box);
    else lines.push([box]);
  }
  const text = lines.map((line) => {
    const rtl = line.filter(({ dir }) => dir === "rtl").length > line.length / 2;
    line.sort((p, q) => rtl ? q.right - p.right : p.left - q.left);
    return line.map((box, i) => {
      const previous = line[i - 1];
      if (!previous) return box.text;
      const gap = rtl ? previous.left - box.right : box.left - previous.right;
      const separator = !/\s$/.test(previous.text) && !/^\s/.test(box.text) && gap > Math.min(previous.height, box.height) * 0.13 ? " " : "";
      return separator + box.text;
    }).join("").trim();
  }).filter(Boolean).join("\n");
  return { text, clipped };
}

/** Şık dizilimi açıksa ayırır. Diğer metni öğretmenin düzenlemesi için olduğu gibi bırakır. */
export function cropTranscriptDraft(text: string): QuestionContent {
  const [question, ...others] = splitPasted(text);
  if (!others.length && question?.type === "MC" && question.stem && question.options.every(Boolean)) {
    return { stem: question.stem, options: question.options };
  }
  return { stem: text.trim() };
}
