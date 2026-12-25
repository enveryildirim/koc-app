/**
 * Yapıştırılan cevap anahtarı metnini cevaplara ayırır (saf). Tanınanlar: "ABCD", "A B C", "1-A 2-B", "1. A" (alt alta),
 * Excel sütunu / satırı, numara satırı + cevap satırı. Emin olunamayan metin tahmin edilmez; `error` döner, alan değişmez.
 * "?" ve "iptal" iptal edilen soru, " " cevabı girilmemiş sorudur.
 */
export type KeyText = { letters: string } | { byNumber: Map<number, string> } | { error: string };

const PAIR_RE = /(\d{1,3})\s*[-–.):=]?\s*([A-E?])(?![\p{L}?])/gu;

export function readKeyText(raw: string, count: number, offset = 0): KeyText {
  const text = raw.toLocaleUpperCase("tr").replace(/İPTAL/g, "?").replace(/\r\n?/g, "\n").replace(/^\n+|\s*\n\s*$/g, "");
  // Boş sorusu olan anahtar olduğu gibi kopyalanmışsa ("AB DE") boşluklar yerinde kalır; "A B C" ise ayraçtır
  if (text.length === count && /^[A-E? ]+$/.test(text) && /[A-E?]{2}/.test(text)) return { letters: text };

  const numbers = [...text.matchAll(/\d+/g)].map((m) => Number(m[0]));
  if (numbers.length) {
    const pairs = [...text.matchAll(PAIR_RE)].map((m) => [Number(m[1]), m[2]] as const);
    if (pairs.length === numbers.length) return numbered(pairs, count, offset);
    // Tablo: önce numaralar, altında cevaplar
    const letters = sequence(text.replace(/\d+/g, " "));
    if (letters?.length === numbers.length) return numbered(numbers.map((n, i) => [n, letters[i]] as const), count, offset);
    return { error: `Numaralarla cevaplar eşleşmiyor. Anahtarı “${offset + 1}-A ${offset + 2}-B” ya da “ABCD” biçiminde yapıştırın.` };
  }
  const letters = sequence(text);
  if (!letters) return { error: "Yapıştırılan metin cevap anahtarı olarak okunamadı. Yalnızca cevapları yapıştırın." };
  if (letters.length > count) return { error: `${letters.length} cevap bulundu, bu bölüm ${count} soruluk. Yalnızca bu bölümün cevaplarını yapıştırın.` };
  return { letters };
}

/** Sırayla cevaplar. Baştaki ve sondaki yazılar atlanır; cevapların arasındaki yazı sırayı kaydırabileceği için kabul edilmez. */
function sequence(text: string): string | null {
  const tokens = text.split(/[^\p{L}?]+/u).filter(Boolean);
  const isKey = (t: string) => /^[A-E?]+$/.test(t);
  // "A kitapçığı", "B grubu": harf cevap değil başlıktır
  const start = tokens.findIndex((t, i) => isKey(t) && !(tokens[i + 1] && !isKey(tokens[i + 1])));
  if (start < 0) return null;
  let end = tokens.length;
  while (!isKey(tokens[end - 1])) end--;
  const body = tokens.slice(start, end);
  return body.every(isKey) ? body.join("") : null;
}

function numbered(pairs: (readonly [number, string])[], count: number, offset = 0): KeyText {
  const byNumber = new Map(pairs);
  if (byNumber.size !== pairs.length) return { error: "Aynı soru numarası birden çok kez geçiyor. Yalnızca bu bölümün cevaplarını yapıştırın." };
  const nums = [...byNumber.keys()].sort((a, b) => a - b);
  const min = offset + 1;
  const max = offset + count;
  if (nums[0] >= min && nums[nums.length - 1] <= max) {
    return { byNumber: offset ? new Map(pairs.map(([n, ch]) => [n - offset, ch])) : byNumber };
  }
  if (offset > 0 && nums[0] >= 1 && nums[nums.length - 1] <= count) return { byNumber };
  // Numaralar başka bir aralıktan devam ediyor (ör. 41–60): yalnızca bölümün tamamı kesintisiz verildiyse kaydırılır
  if (nums.length === count && nums[count - 1] - nums[0] === count - 1) return { letters: nums.map((n) => byNumber.get(n)).join("") };
  return { error: `Soru numaraları ${min}–${max} aralığında değil. Yalnızca bu bölümün cevaplarını yapıştırın.` };
}

/** Yapıştırılan metni eldeki anahtara işler; `start`–`end` alandaki seçimdir (numaralı anahtarda kullanılmaz). */
export function pasteKey(current: string, raw: string, count: number, start = 0, end = current.length, offset = 0): { key: string } | { error: string } {
  const read = readKeyText(raw, count, offset);
  if ("error" in read) return read;
  if ("byNumber" in read) {
    const key = Array.from({ length: count }, (_, i) => read.byNumber.get(i + 1) ?? current[i] ?? " ").join("");
    return { key: key.trimEnd() };
  }
  if (read.letters.length === count) return { key: read.letters };
  const key = current.slice(0, start) + read.letters + current.slice(end);
  return key.length > count ? { error: `Yapıştırınca ${key.length} cevap oluyor, bu bölüm ${count} soruluk.` } : { key };
}

/** Cevabı girilmiş soru sayısı (boşluk sayılmaz, iptal sayılır). */
export const answeredCount = (key: string) => key.replace(/\s/g, "").length;
