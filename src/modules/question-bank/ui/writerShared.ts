import { countBlanks, LIMITS } from "../index";

/** Soru yazma ekranının ortak tipleri ve yardımcıları (tek tek yaz ve yapıştır-böl). */
export type Common = { subject: string; topic: string; grade: string; difficulty: number; level: string; optionCount: number; sourceNote: string };
export type EditItem = {
  id: string;
  type: string;
  stem: string;
  options: string[];
  answer: string;
  subject: string;
  topic: string;
  grade: string;
  difficulty: number;
  level: string;
  hasImage: boolean;
  explanation: string;
  sourceNote: string;
};

export const COMMON_KEY = "qb-writer-common";
export const API_NEW = "/api/org/question-bank/written";
export const API_ITEM = (id: string) => `/api/org/question-bank/questions/${id}`;
export const DEFAULT_COMMON: Common = { subject: "", topic: "", grade: "", difficulty: 2, level: "", optionCount: 4, sourceNote: "" };

export function loadCommon(): Common {
  try {
    const raw = localStorage.getItem(COMMON_KEY);
    return raw ? { ...DEFAULT_COMMON, ...JSON.parse(raw) } : DEFAULT_COMMON;
  } catch {
    return DEFAULT_COMMON;
  }
}
export function saveCommon(c: Common) {
  try {
    localStorage.setItem(COMMON_KEY, JSON.stringify(c));
  } catch {}
}

/** Büyük ya da desteklenmeyen görseli tarayıcıda küçültür (en uzun kenar 1800 px, JPEG). */
export async function fitImage(file: File): Promise<File> {
  const ok = ["image/png", "image/jpeg", "image/webp"].includes(file.type);
  if (ok && file.size <= LIMITS.cropMB * 1024 * 1024 * 0.9) return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Görsel işlenemedi.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.88));
  if (!blob) throw new Error("Görsel işlenemedi.");
  return new File([blob], "gorsel.jpg", { type: "image/jpeg" });
}

/** Kaydı engelleyen sorunlar (sunucu da aynılarını denetler); cevap eksikliği engellemez. */
export function blocking(d: { type: string; stem: string; options: string[]; hasImage?: boolean }) {
  if (!d.stem.trim() && !d.hasImage) return "Soru metni boş";
  if (d.type === "MC") {
    const o = trimOptions(d.options);
    if (o.length < 2) return "En az iki şık gerekli";
    if (o.some((x) => !x.trim())) return "Boş şık var";
  }
  if (d.type === "FILL" && !countBlanks(d.stem)) return "Boşluk (___) yok";
  return "";
}
export const trimOptions = (o: string[]) => {
  const l = [...o];
  while (l.length > 2 && !l[l.length - 1].trim()) l.pop();
  return l;
};

export const tagsOf = (c: Common) => ({ subject: c.subject.trim(), topic: c.topic.trim(), grade: c.grade, difficulty: c.difficulty, level: c.level, sourceNote: c.sourceNote.trim() });
