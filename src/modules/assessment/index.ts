/** assessment — sözlü / yazılı / uygulama değerlendirmesi ve puan cetvelleri (istemci + sunucu güvenli). */

export type Criterion = { name: string; max: number };

export const ASSESSMENT_TYPES: Record<string, { label: string; short: string }> = {
  ORAL: { label: "Sözlü", short: "Sözlü" },
  WRITTEN: { label: "Yazılı", short: "Yazılı" },
  PRACTICE: { label: "Uygulama / proje", short: "Uygulama" },
};
export const ASSESSMENT_TYPE_KEYS = Object.keys(ASSESSMENT_TYPES);

export function parseCriteria(json: string): Criterion[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.map((c) => ({ name: String(c.name), max: Number(c.max) })) : [];
  } catch {
    return [];
  }
}

export const maxTotalOf = (c: Criterion[]) => c.reduce((s, x) => s + x.max, 0);

/** Telefonda hızlı giriş düğmeleri: küçük ölçekte bütün değerler, büyükte beş basamak. */
export function quickValues(max: number) {
  if (max <= 10) return Array.from({ length: max + 1 }, (_, i) => i);
  return [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(max * f));
}

/** Yüzde etiketinin rengi (takibat ekranlarında ortak). */
export function percentTone(p: number | null | undefined) {
  if (p === null || p === undefined) return "text-lead";
  if (p >= 85) return "text-emerald-700";
  if (p >= 70) return "text-graphite";
  if (p >= 50) return "text-amber-700";
  return "text-red-700";
}

export const fmtPercent = (p: number | null | undefined) => (p === null || p === undefined ? "—" : `%${Math.round(p)}`);
export * from "./written-import";
