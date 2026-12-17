import type { Crop } from "./types";
import { TEXT_LIMITS } from "./written";

export type CropReadingOrder = "left-first" | "right-first" | "top-down";

export function compareCrops(a: Crop, b: Crop, order: CropReadingOrder) {
  if (order === "top-down") return a.y - b.y || a.x - b.x;
  const column = (crop: Crop) => {
    if (crop.w >= 0.6) return 0;
    const onRight = crop.x + crop.w / 2 > 0.5;
    return onRight === (order === "right-first") ? 0 : 1;
  };
  return column(a) - column(b) || a.y - b.y || a.x - b.x;
}

export function parseQuestionNumber(value: string) {
  const number = Number(value);
  return /^\d+$/.test(value) && Number.isSafeInteger(number) && number > 0 ? number : undefined;
}

export function cropSourceNote(note: string, sourceName: string, page: number, number?: number) {
  const label = note.trim();
  if (number === undefined) return label ? `${label}, s. ${page}` : "";
  const position = `s. ${page} · soru ${number}`;
  const name = (label || sourceName.trim()).slice(0, TEXT_LIMITS.sourceNote - position.length - 3).trimEnd();
  return name ? `${name} · ${position}` : position;
}

export function questionNumberFromSourceNote(note: string) {
  return parseQuestionNumber(note.match(/(?:^| · )soru (\d+)$/)?.[1] ?? "");
}

/**
 * Bir kutuyu listede `from` konumundan `to` konumuna taşır.
 * Listede numaralandırma yapılmışsa, yeni sıraya göre numaraları baştan ardışık yeniden atar.
 */
export function reorderAndRenumber<T extends { number?: string }>(list: T[], from: number, to: number, fallbackStart = 1): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);

  const parsed = list.map((b) => parseQuestionNumber(b.number ?? "")).filter((n): n is number => n !== undefined);
  if (!parsed.length) return next;
  const start = Math.min(...parsed) || fallbackStart;
  return next.map((b, i) => ({ ...b, number: String(start + i) }));
}

/**
 * `fromIndex` sorusunun konusunu kendisinden sonraki boş konulu sorulara kopyalar;
 * başka bir özel konu atanmış ilk soruda durur.
 */
export function applyTopicDown<T extends { topic: string }>(list: T[], fromIndex: number): T[] {
  const source = list[fromIndex]?.topic.trim();
  if (!source || fromIndex < 0 || fromIndex >= list.length - 1) return list;
  const next = [...list];
  for (let i = fromIndex + 1; i < next.length; i++) {
    const existing = next[i].topic.trim();
    if (existing && existing !== source) break;
    next[i] = { ...next[i], topic: source };
  }
  return next;
}
