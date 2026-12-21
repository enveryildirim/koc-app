/**
 * AÖL güvenlik kodu (randomImage.aspx) için saf fonksiyonlar: rakamları ayırma, özellik vektörü, en yakın komşu.
 * Resim çözme (sharp) ve model dosyası `captcha.ts`te; bu dosya eğitim betiği ve testler için bağımlılıksızdır.
 *
 * Resim 200×50, açık zemin üzerine gri nokta gürültüsü ve 4 rakam. Her rakamın rengi, yazı tipi, boyu ve eğimi
 * değişir ama rakamlar yatayda birbirine değmez. Bu yüzden sütun yoğunluğuyla ayrılıp her biri ayrı sınıflandırılır.
 */

export const CODE_LENGTH = 4;
/** Rakam kare çerçeveye ortalanıp SIZE×SIZE yoğunluk ızgarasına indirilir. */
export const SIZE = 16;

export type Glyph = Float32Array;
export type Model = { size: number; k: number; samples: { digit: string; vector: Glyph }[] };

/** Koyu ya da belirgin renkli piksel mürekkeptir; gri gürültü noktaları ve açık zemin değildir. */
function isInk(r: number, g: number, b: number) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  return max < 150 || (max - min > 60 && max < 230);
}

/** Ham RGB(A) piksellerden rakam vektörleri. 4 rakam ayrılamazsa null. */
export function glyphs(pixels: Uint8Array | Buffer, width: number, height: number, channels: number): Glyph[] | null {
  const ink = new Uint8Array(width * height);
  for (let p = 0; p < width * height; p++) ink[p] = isInk(pixels[p * channels], pixels[p * channels + 1], pixels[p * channels + 2]) ? 1 : 0;

  const column = new Array<number>(width).fill(0);
  for (let x = 0; x < width; x++) for (let y = 0; y < height; y++) column[x] += ink[y * width + x];

  // Tek tük gürültüyü atmak için sütunda en az 2 mürekkep pikseli, parçada en az 3 sütun
  let runs: [number, number][] = [];
  let start = -1;
  for (let x = 0; x <= width; x++) {
    const on = x < width && column[x] >= 2;
    if (on && start < 0) start = x;
    if (!on && start >= 0) { runs.push([start, x]); start = -1; }
  }
  runs = runs.filter(([a, b]) => b - a >= 3);
  // Kopuk çizilmiş rakam (ör. 4'ün ayağı) birden çok parça verebilir: en dar boşluktan birleştir
  while (runs.length > CODE_LENGTH) {
    let best = 0, gap = Infinity;
    for (let i = 0; i < runs.length - 1; i++) {
      const g = runs[i + 1][0] - runs[i][1];
      if (g < gap) { gap = g; best = i; }
    }
    runs.splice(best, 2, [runs[best][0], runs[best + 1][1]]);
  }
  if (runs.length !== CODE_LENGTH) return null;
  return runs.map((run) => vector(ink, width, height, run));
}

function vector(ink: Uint8Array, width: number, height: number, [a, b]: [number, number]): Glyph {
  let top = height, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = a; x < b; x++) if (ink[y * width + x]) { if (y < top) top = y; bottom = y; }
  const w = b - a, h = bottom - top + 1, side = Math.max(w, h);
  const ox = a - (side - w) / 2, oy = top - (side - h) / 2;
  const out = new Float32Array(SIZE * SIZE);
  for (let gy = 0; gy < SIZE; gy++) for (let gx = 0; gx < SIZE; gx++) {
    const x0 = Math.floor(ox + (gx * side) / SIZE), x1 = Math.ceil(ox + ((gx + 1) * side) / SIZE);
    const y0 = Math.floor(oy + (gy * side) / SIZE), y1 = Math.ceil(oy + ((gy + 1) * side) / SIZE);
    let sum = 0, count = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      count++;
      if (x >= a && x < b && y >= 0 && y < height) sum += ink[y * width + x];
    }
    out[gy * SIZE + gx] = count ? sum / count : 0;
  }
  return out;
}

function distance(a: Glyph, b: Glyph) {
  let d = 0;
  for (let i = 0; i < a.length; i++) { const t = a[i] - b[i]; d += t * t; }
  return d;
}

/** En yakın k örneğin sıra ağırlıklı oyu. */
export function classify(model: Model, glyph: Glyph): string {
  const nearest: { d: number; digit: string }[] = [];
  for (const sample of model.samples) {
    const d = distance(sample.vector, glyph);
    if (nearest.length < model.k || d < nearest[nearest.length - 1].d) {
      nearest.push({ d, digit: sample.digit });
      nearest.sort((x, y) => x.d - y.d);
      if (nearest.length > model.k) nearest.pop();
    }
  }
  const votes = new Map<string, number>();
  nearest.forEach(({ digit }, i) => votes.set(digit, (votes.get(digit) ?? 0) + 1 / (1 + i)));
  return [...votes].sort((x, y) => y[1] - x[1])[0]?.[0] ?? "?";
}

/**
 * Aynı oturumdan okunan resimlerin oylaması: kod oturum boyunca aynıdır, yalnızca çizimi değişir.
 * Her konumda en çok çıkan rakam seçilir; eşitlikte önce görülen. Hiç resim okunamadıysa null.
 */
export function voteCode(readings: string[][]): string | null {
  if (!readings.length) return null;
  let code = "";
  for (let pos = 0; pos < CODE_LENGTH; pos++) {
    const votes = new Map<string, number>();
    for (const reading of readings) votes.set(reading[pos], (votes.get(reading[pos]) ?? 0) + 1);
    code += [...votes].sort((x, y) => y[1] - x[1])[0][0];
  }
  return code;
}

/** Model dosyası: rakam başına örnek vektörleri, 0–255'e nicelenmiş ve base64. */
export type ModelFile = { size: number; k: number; samples: Record<string, string[]> };

export function encodeModel(model: Model): ModelFile {
  const samples: Record<string, string[]> = {};
  for (const { digit, vector } of model.samples) {
    (samples[digit] ??= []).push(Buffer.from(Uint8Array.from(vector, (v) => Math.round(v * 255))).toString("base64"));
  }
  return { size: model.size, k: model.k, samples };
}

export function decodeModel(file: ModelFile): Model {
  const samples = Object.entries(file.samples).flatMap(([digit, list]) =>
    list.map((b64) => ({ digit, vector: Float32Array.from(Buffer.from(b64, "base64"), (v) => v / 255) })));
  return { size: file.size, k: file.k, samples };
}
