/**
 * Yazılı (tahriri) sonuç aktarımı: dışarıda yapılan imtihanın puanları (ör. Türkiye geneli tahriri) Excel'den bir
 * yazılı değerlendirme olarak kaydedilir. Saf kısım: şablon başlıkları ve puan okuma.
 */
export const WRITTEN_IMPORT_SHEET = "Yazılı Sonuçlar";
export const WRITTEN_IMPORT_HEADERS = { studentNo: "Öğrenci No", studentName: "Ad Soyad", score: "Puan" } as const;

/** Hücredeki puan: boş → undefined (atlanır), "G" / "girmedi" / "-" → null (gelmedi), 0–max sayı → yuvarlanmış puan (bir ondalık), aksi NaN. */
export function parseWrittenScore(cell: unknown, max: number): number | null | undefined {
  const text = String(cell ?? "").trim();
  if (!text) return undefined;
  if (/^(g|g[iı]rmed[iı]|gelmed[iı]|-)$/.test(text.toLocaleLowerCase("tr"))) return null;
  const n = Number(text.replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > max) return NaN;
  return Math.round(n * 10) / 10;
}
