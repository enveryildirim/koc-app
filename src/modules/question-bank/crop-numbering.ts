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
