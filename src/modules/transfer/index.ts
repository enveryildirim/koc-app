/**
 * transfer — kurum taşıma: bir kurumun ders yapısını ve içeriğini paket (zip) olarak dışa aktarma ve başka bir kuruma
 * (aynı ya da başka ortamda) içe aktarma. İstemci + sunucu güvenli tanımlar.
 */

export * from "./templates";

/** Paket biçim sürümü: paketin dosya düzeni değişirse artar. */
export const TRANSFER_FORMAT = 1;

/** Yükleme üst sınırı (MB). Kaynak PDF'leriyle bir kurum paketi ~150 MB; vekil (Traefik) sınırı da 200 MB (DEPLOY.md 2.12). */
export const TRANSFER_MAX_MB = 200;

/** Pakete isteğe bağlı giren parçalar. Ders ve düzey kataloğu her pakette vardır (diğer her şey ona bağlıdır). */
export const TRANSFER_PARTS = {
  curriculum: "Müfredat",
  questions: "Soru havuzu",
  classes: "Sınıflar ve dersleri",
  plans: "Yıllık planlar",
  holidays: "Tatiller",
  rubrics: "Puan cetvelleri",
} as const;
export type TransferPart = keyof typeof TRANSFER_PARTS;

/** Soru havuzu seçenekleri. */
export const QUESTION_OPTIONS = {
  archived: "Arşivdeki sorular",
  sources: "Kaynak dosyaları (PDF)",
} as const;

export type TransferRow = { label: string; created: number; skipped: number; note?: string };
export type TransferReport = {
  /** false: önizleme (hiçbir şey yazılmadı) */
  applied: boolean;
  source: { institution: string; exportedAt: string; parts: string[] };
  rows: TransferRow[];
  /** Pakette sınıf varsa: ekleneceği eğitim yılı seçenekleri ve kullanılan seçim ("new": paketteki yıl açılır; null: yılsız) */
  years?: { options: { id: string; label: string }[]; selected: string | null };
};
