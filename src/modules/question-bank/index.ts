/** question-bank — soru havuzu: kaynaktan soru kesme, etiketleme (istemci + sunucu güvenli). */
export * from "./types";
export { detectQuestions, type DetectOptions } from "./detect";
export * from "./written";
export { SIMILAR_KINDS, SIMILARITY, findSimilar, type SimilarKind, type SimilarHit, type SimDoc } from "./similarity";
export { splitPasted, type DraftQuestion } from "./paste";

export const DIFFICULTY: Record<number, string> = { 1: "Kolay", 2: "Orta", 3: "Zor" };
export const ANSWERS = ["A", "B", "C", "D", "E"] as const;
// Ders ve sınıf / seviye için sabit liste yok: seçenekler kurumun girdiklerinden gelir (Dersler, Sınıflar, Müfredat, havuz).

/** Tek seferde kaydedilebilecek soru sayısı ve dosya sınırları (sunucu da denetler). */
/** Tek yazılı sorunun JSON gövdesi: bütün alanlar en uzun hâlinde (Arapça dahil) bunun altında kalır. */
export const QUESTION_BODY_BYTES = 128 * 1024;

/** `requestMB`: tek yükleme isteğinin üst sınırı (kaynak resimleri ya da bir kayıt turundaki soru görselleri toplamı). */
export const LIMITS = { batch: 60, sourceMB: 40, imageMB: 15, cropMB: 5, requestMB: 200, maxImages: 20 };
