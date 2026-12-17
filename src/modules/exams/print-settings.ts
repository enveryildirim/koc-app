/**
 * Kitapçık baskı ayarları (istemci + sunucu güvenli).
 * Veritabanında Exam.printSettings JSON sütununda saklanır; parsePrintSettings bozuk JSON'da fırlatmaz.
 */

export type FontSizeKey = "normal" | "large" | "xlarge";
export type ArabicScale = 1 | 1.25 | 1.5 | 1.75;
export type PrintDensity = "normal" | "compact" | "tight";

export type ExamPrintSettings = {
  fontSize: FontSizeKey;
  arabicScale: ArabicScale;
  density: PrintDensity;
  sectionBreaks: boolean;
  quote: string;
  cover: boolean;
  coverNotes: string;
  coverSignature: boolean;
};

export const FONT_SIZE_PX: Record<FontSizeKey, number> = {
  normal: 14,
  large: 16,
  xlarge: 18,
};

export const FONT_SIZE_LABELS: Record<FontSizeKey, string> = {
  normal: "Normal",
  large: "Büyük",
  xlarge: "Çok büyük",
};

export const ARABIC_SCALES: ArabicScale[] = [1, 1.25, 1.5, 1.75];

export const DENSITY_STYLES: Record<PrintDensity, { gapPx: number; lineHeight: number; label: string }> = {
  normal: { gapPx: 18, lineHeight: 1.55, label: "Normal" },
  compact: { gapPx: 11, lineHeight: 1.42, label: "Sıkı" },
  tight: { gapPx: 7, lineHeight: 1.32, label: "Çok sıkı" },
};

export const DEFAULT_COVER_NOTES = [
  "Sınav başlamadan önce kitapçığın sayfalarını kontrol ediniz; eksik veya hatalı baskı varsa gözetmene bildiriniz.",
  "Cevaplarınızı optik forma kurşun kalemle, taşırmadan kodlayınız.",
  "Kitapçık türünü optik formda ilgili alana kodlamayı unutmayınız.",
].join("\n");

export const DEFAULT_PRINT_SETTINGS: ExamPrintSettings = {
  fontSize: "normal",
  arabicScale: 1.25,
  density: "normal",
  sectionBreaks: true,
  quote: "",
  cover: false,
  coverNotes: DEFAULT_COVER_NOTES,
  coverSignature: true,
};

const VALID_FONTS = new Set<string>(["normal", "large", "xlarge"]);
const VALID_SCALES = new Set<number>([1, 1.25, 1.5, 1.75]);
const VALID_DENSITIES = new Set<string>(["normal", "compact", "tight"]);

/** Kayıtlı JSON'u gevşek okur; geçersiz veya eksik alanlarda varsayılanı döner. */
export function parsePrintSettings(raw: string | null | undefined): ExamPrintSettings {
  if (!raw) return { ...DEFAULT_PRINT_SETTINGS };
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    if (!obj || typeof obj !== "object") return { ...DEFAULT_PRINT_SETTINGS };
    return {
      fontSize: typeof obj.fontSize === "string" && VALID_FONTS.has(obj.fontSize) ? (obj.fontSize as FontSizeKey) : DEFAULT_PRINT_SETTINGS.fontSize,
      arabicScale: typeof obj.arabicScale === "number" && VALID_SCALES.has(obj.arabicScale) ? (obj.arabicScale as ArabicScale) : DEFAULT_PRINT_SETTINGS.arabicScale,
      density: typeof obj.density === "string" && VALID_DENSITIES.has(obj.density) ? (obj.density as PrintDensity) : DEFAULT_PRINT_SETTINGS.density,
      sectionBreaks: typeof obj.sectionBreaks === "boolean" ? obj.sectionBreaks : DEFAULT_PRINT_SETTINGS.sectionBreaks,
      quote: typeof obj.quote === "string" ? obj.quote.slice(0, 300) : DEFAULT_PRINT_SETTINGS.quote,
      cover: typeof obj.cover === "boolean" ? obj.cover : DEFAULT_PRINT_SETTINGS.cover,
      coverNotes: typeof obj.coverNotes === "string" ? obj.coverNotes.slice(0, 1500) : DEFAULT_PRINT_SETTINGS.coverNotes,
      coverSignature: typeof obj.coverSignature === "boolean" ? obj.coverSignature : DEFAULT_PRINT_SETTINGS.coverSignature,
    };
  } catch {
    return { ...DEFAULT_PRINT_SETTINGS };
  }
}
