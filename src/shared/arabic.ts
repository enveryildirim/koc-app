/**
 * Metindeki Arapça ve Osmanlıca (Arap harfli) bölümleri ayırır.
 * Harekeler (064B–065F, 0670), Kur'an işaretleri (06D6–06ED) ve uzatılmış Arap blokları dahildir.
 */
const ARABIC_CHAR = "[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]";
// Arapça harfler, harekeler ve aradaki boşluk/noktalama dizilerini tek parça tutar.
const ARABIC_RUN_RE = new RegExp(`(${ARABIC_CHAR}+(?:[\\s\u060C\u061B\u061F\u0640\uFD3E\uFD3F()«»\\-–—]*${ARABIC_CHAR}+)*)`, "g");

export type TextRun = { text: string; arabic: boolean };

/** Metni düz ve Arap harfli parçalara böler. Arap harfi yoksa tek parça döner. */
export function splitArabicRuns(text: string): TextRun[] {
  if (!text || !ARABIC_RUN_RE.test(text)) return [{ text, arabic: false }];
  ARABIC_RUN_RE.lastIndex = 0;
  const out: TextRun[] = [];
  let last = 0;
  for (const match of text.matchAll(ARABIC_RUN_RE)) {
    const idx = match.index ?? 0;
    if (idx > last) out.push({ text: text.slice(last, idx), arabic: false });
    out.push({ text: match[0], arabic: true });
    last = idx + match[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), arabic: false });
  return out;
}
