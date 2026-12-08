import type { Beat, Device } from "../components/Screen";

/** Bölümdeki adım: step verilirse soldaki listede o adım (1'den başlar) etkin olur. */
export type HowToBeat = Beat & { step?: number };

/** Tek cihazda geçen bölüm. Zamanlar bölüm başından saniye; hedefler "çekim.anahtar" (capture/howto.mjs). */
export type HowToSegment = {
  device: Device;
  seconds: number;
  beats: HowToBeat[];
};

/** Bir "nasıl yapılır" videosu: açılış, bir ya da birkaç ekran bölümü, kapanış. */
export type HowToSpec = {
  /** Dosya ve kompozisyon adı: public/videolar/<id>.mp4 */
  id: string;
  /** "Yoklama almak" */
  title: string;
  /** Kimin işi: "Öğretmen · telefon" */
  who: string;
  /** Soldaki numaralı adımlar (kısa, emir kipinde). */
  steps: string[];
  segments: HowToSegment[];
};
