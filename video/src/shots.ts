/** capture/capture.mjs çıktısı (public/shots/shots.json). Ölçüler CSS pikseli. */
export type Box = { x: number; y: number; w: number; h: number };
export type Shot = { file: string; width: number; height: number; targets: Record<string, Box> };
export type Shots = Record<string, Shot>;

/** "çekim.anahtar" biçimindeki hedefin kutusu. */
export function target(shots: Shots, ref: string): Box {
  const [name, key] = ref.split(".");
  const box = shots[name]?.targets[key];
  if (!box) throw new Error(`Hedef yok: ${ref}. Görüntüleri yeniden alın (npm run capture).`);
  return box;
}

/** Kutuların hepsini içine alan kutu. */
export function union(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const r = Math.max(...boxes.map((b) => b.x + b.w));
  const bottom = Math.max(...boxes.map((b) => b.y + b.h));
  return { x, y, w: r - x, h: bottom - y };
}
