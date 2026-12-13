import { searchKey } from "../written";

const STOP = new Set(["ayni", "bulma", "bulmak", "dusen", "eden", "gore", "hangi", "hesaplama", "hesaplamak", "ilgili", "icin",
  "kactir", "kalan", "nedir", "olan", "soru", "sorular", "sorulari", "verilen", "verilere", "yapma"]);
const termKey = (word: string) => word.length > 5 ? word.slice(0, 5) : word;

// Türkçe ders dilinde aynı kavramın kısa ve açıklamalı kullanımları.
const CONCEPTS = [
  /\b(?:tablo\w*|cizelge\w*)\b/,
  /\b(?:aritmetik ortalama\w*|ortalama\w*|gun basina dusen\w*|kisi basina dusen\w*)\b/,
  /\b(?:grafik\w*|grafi[gk]\w*|gorsel veri\w*)\b/,
  /\b(?:olasilik\w*|ihtimal\w*|sans\w*)\b/,
  /\b(?:uslu\w*|usleri\w*|kuvvet\w*|ayni tabanli\w*)\b/,
  /\b(?:kesir\w*|payda\w*|butun\w*.{0,25}\bpayi\w*)\b/,
  /\b(?:birim zamanda|surat\w*|kilometre\w*|km sa|hiz\w*)\b/,
  /\b(?:ucgen\w*|uc koseli\w*|kenar uzunluklari uc\w*)\b/,
  /\b(?:isim fiil\w*|ad eylem\w*)\b/,
  /\b(?:es anlam\w*|anlamdas\w*)\b/,
  /\b(?:isikla besin\w*|fotosentez\w*|isik enerjisi.{0,20}\bbesin\w*)\b/,
  /\b(?:maddenin hal degisimi\w*|hal degisimi\w*|erime\w*|donma\w*|buharlasma\w*)\b/,
];

/** Kısa ders terimleri yakın model puanlarının sırasını iyileştirir. Tek başına sonuç üretmez. */
export function meaningRanker(query: string) {
  const key = searchKey(query);
  const terms = new Set(key.split(" ").filter((word) => word.length >= 4 && !STOP.has(word) && !/^\d+$/.test(word)).map(termKey));
  const concepts = CONCEPTS.filter((pattern) => pattern.test(key));
  return (cosine: number, passage: string) => {
    const text = searchKey(passage);
    const tokens = new Set(text.split(" ").map(termKey));
    const overlap = [...terms].filter((term) => tokens.has(term)).length;
    const conceptOverlap = concepts.filter((pattern) => pattern.test(text)).length;
    return cosine + Math.min(0.05, overlap * 0.025) + Math.min(0.12, conceptOverlap * 0.06);
  };
}
