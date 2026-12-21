/**
 * Soru bulucu (sunucudaki `question-crop --json`, bkz. services/question-crop) sonucunu kesme ekranının
 * kutularına çevirir. Saf fonksiyonlar: istemci ve sunucu güvenli.
 *
 * Kesme ekranında bir kutu tek sayfadaki tek sorudur. Bu yüzden:
 * - Sütun / sayfa sonunda bölünmüş sorunun devam parçası numarasız ayrı kutu olur ("N. sorunun devamı").
 * - Ortak yönerge ayrı yerde durur; kutuya eklenmez, sorunun notunda yeri söylenir.
 * Her iki durumda kutu incelenecek (kırmızı) olur: kesilen görsel tek başına eksiktir.
 */
import { ANSWERS, type Crop } from "./index";

export type AutoDetectPart = { page: number } & Crop;

export type AutoDetectQuestion = {
  section: string;
  number: number;
  answer: string | null;
  parts: AutoDetectPart[];
  instruction: AutoDetectPart | null;
  flags: string[];
  review: boolean;
};

export type AutoDetectResult = { version: number; pages: number; issues: string[]; questions: AutoDetectQuestion[] };

/** Kaynağın soru bulucu durumu. off: sunucuda soru bulucu kurulu değil ya da kaynak PDF değil. */
export type AutoDetectStatus =
  | { state: "off" }
  | { state: "running" }
  | { state: "failed"; error: string }
  | { state: "done"; result: AutoDetectResult };

export type Suggestion = { crop: Crop; number?: string; answer: string; review: boolean; notes: string[] };

/** İşaretlerin öğretmene gösterilen açıklaması (question_crop/validate.py ile aynı adlar). */
export const AUTO_FLAG_TEXT: Record<string, string> = {
  sequence: "numara sırası bozuk",
  key_count: "cevap anahtarıyla soru sayısı uyuşmuyor",
  no_key: "cevap anahtarında yok",
  options: "A–D şıkları bulunamadı",
  overlap: "başka soruyla çakışıyor",
  empty: "içerik yok",
  short_section: "şüpheli kısa bölüm",
  multi_part_open: "bölünmüş soru (doğrulanamadı)",
  trailing: "son şıktan sonra kopuk içerik",
  instruction: "ortak yönergenin kapsamı okunamadı",
  multi_part: "sütun/sayfa arası bölünmüş",
  alternative: "aynı numaralı alternatif soru (ör. mezhebe göre)",
};

const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const isPart = (p: unknown): p is AutoDetectPart => {
  const o = p as Record<string, unknown> | null;
  return !!o && Number.isInteger(o.page) && (o.page as number) >= 1 && ["x", "y", "w", "h"].every((k) => num(o[k]));
};

/** Dış süreçten gelen JSON'u doğrular; biçim bozuksa null. */
export function parseAutoDetect(raw: unknown): AutoDetectResult | null {
  const o = raw as Record<string, unknown> | null;
  if (!o || o.version !== 1 || !Array.isArray(o.questions)) return null;
  const questions: AutoDetectQuestion[] = [];
  for (const q of o.questions as Record<string, unknown>[]) {
    if (!q || !Number.isInteger(q.number) || !Array.isArray(q.parts) || !q.parts.every(isPart)) return null;
    if (q.instruction != null && !isPart(q.instruction)) return null;
    questions.push({
      section: String(q.section ?? ""),
      number: q.number as number,
      answer: typeof q.answer === "string" ? q.answer : null,
      parts: q.parts as AutoDetectPart[],
      instruction: (q.instruction as AutoDetectPart | null) ?? null,
      flags: Array.isArray(q.flags) ? q.flags.map(String) : [],
      review: q.review === true,
    });
  }
  return {
    version: 1,
    pages: Number.isInteger(o.pages) ? (o.pages as number) : 0,
    issues: Array.isArray(o.issues) ? o.issues.map(String) : [],
    questions,
  };
}

const clip = (c: Crop): Crop => {
  const x = Math.min(1, Math.max(0, c.x));
  const y = Math.min(1, Math.max(0, c.y));
  return { x, y, w: Math.max(0, Math.min(1 - x, c.w)), h: Math.max(0, Math.min(1 - y, c.h)) };
};

/** Sonucu sayfa (1 tabanlı) → okuma sırasıyla kutu önerileri olarak verir. */
export function suggestionsByPage(result: AutoDetectResult): Record<number, Suggestion[]> {
  const out: Record<number, Suggestion[]> = {};
  const push = (page: number, s: Suggestion) => (out[page] ??= []).push(s);
  for (const q of result.questions) {
    const [first, ...rest] = q.parts;
    if (!first) continue;
    const notes = q.flags.filter((f) => f !== "multi_part").map((f) => AUTO_FLAG_TEXT[f] ?? f);
    if (rest.length) notes.push(`devamı ayrı kutuda (s. ${[...new Set(rest.map((p) => p.page))].join(", ")})`);
    if (q.instruction) notes.push(`ortak yönergesi kesime dahil değil (s. ${q.instruction.page})`);
    const review = q.review || rest.length > 0 || !!q.instruction;
    const answer = q.answer && (ANSWERS as readonly string[]).includes(q.answer) ? q.answer : "";
    push(first.page, { crop: clip(first), number: String(q.number), answer, review, notes });
    for (const p of rest) push(p.page, { crop: clip(p), answer: "", review: true, notes: [`${q.number}. sorunun devamı`] });
  }
  return out;
}

/** Durum satırı: "50 soru bulundu, 4'ü incelenmeli". */
export function autoDetectSummary(result: AutoDetectResult) {
  const all = Object.values(suggestionsByPage(result)).flat();
  const questions = all.filter((s) => s.number !== undefined).length;
  const review = all.filter((s) => s.review).length;
  if (!questions) return "Soru bulucu bu PDF'te soru bulamadı; basit bulma kullanılıyor.";
  return `Soru bulucu ${questions} soru buldu${review ? `, ${review} kutu incelenmeli (kırmızı)` : ""}.`;
}
