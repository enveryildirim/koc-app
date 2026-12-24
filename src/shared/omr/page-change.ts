/**
 * Kadrajdaki kâğıt değişti mi (saf)? Köşeler hep göründüğünde, yani üst üste duran formlarda, kâğıdın değiştiği yalnız
 * içeriğinden anlaşılır: el yazısı, işaretler ve kişisel formda kare kod.
 *
 * Eşiklenmiş önizlemeden sayfa üzerinde sabit bir ızgaranın koyuluk oranları çıkarılır. Izgara köşe karelerine göre
 * kurulduğu için kâğıdın ya da telefonun oynaması ölçüyü az değiştirir.
 */
import { PAGE_H, PAGE_W } from "./layout";
import { applyH, type ImageLike } from "./page-geometry";

const CELL_MM = 3;
const STEPS = 4;
const EDGE_MM = 20;
const COLS = Math.floor((PAGE_W - 2 * EDGE_MM) / CELL_MM);
const ROWS = Math.floor((PAGE_H - 2 * EDGE_MM) / CELL_MM);

export const PRINT_CELLS = COLS * ROWS;

/** `dark`: hücredeki koyu nokta oranı. `light`: hücrenin en parlak noktası, yani kâğıdın kendisi (0–255). */
export type PagePrint = { dark: Float32Array; light: Float32Array };

export function pagePrint(image: ImageLike, dark: Uint8Array, matrix: number[]): PagePrint {
  const { data, width, height } = image;
  const print = { dark: new Float32Array(PRINT_CELLS), light: new Float32Array(PRINT_CELLS) };
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    let hit = 0;
    let light = 0;
    for (let i = 0; i < STEPS; i++) for (let j = 0; j < STEPS; j++) {
      const [px, py] = applyH(matrix, EDGE_MM + (col + (i + 0.5) / STEPS) * CELL_MM, EDGE_MM + (row + (j + 0.5) / STEPS) * CELL_MM);
      const x = Math.round(px);
      const y = Math.round(py);
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const at = y * width + x;
      hit += dark[at];
      light = Math.max(light, 0.299 * data[at * 4] + 0.587 * data[at * 4 + 1] + 0.114 * data[at * 4 + 2]);
    }
    print.dark[row * COLS + col] = hit / STEPS ** 2;
    print.light[row * COLS + col] = light;
  }
  return print;
}

/** Bir hücrenin değişmiş sayılması için koyuluk oranındaki en az fark. */
const CELL_DIFF = 0.5;
/** Kâğıdın değişmiş sayılması için en az hücre sayısı (aynı kâğıt oynayınca, bulanıkken ya da gölgede 0 ölçüldü). */
const CHANGED_CELLS = 3;
/** Işık değişimi ayıklandıktan sonra çevresi bundan çok kararan hücrenin üstü örtülmüştür (el, kol). */
const COVERED = 0.88;

const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1] || 1;

/** İki kâğıt farklı mı: yeni beliren ve (üstü örtülmediği hâlde) kaybolan işaretler sayılır. */
export function pageChanged(before: PagePrint, now: PagePrint) {
  const ratio = Array.from(now.light, (light, i) => light / Math.max(1, before.light[i]));
  const exposure = median([...ratio]);
  const covered = (index: number) => {
    const row = Math.floor(index / COLS);
    const col = index % COLS;
    const around: number[] = [];
    for (let r = Math.max(0, row - 2); r <= Math.min(ROWS - 1, row + 2); r++) {
      for (let c = Math.max(0, col - 2); c <= Math.min(COLS - 1, col + 2); c++) around.push(ratio[r * COLS + c]);
    }
    return median(around) < COVERED * exposure;
  };
  let changed = 0;
  for (let i = 0; i < now.dark.length; i++) {
    const diff = now.dark[i] - before.dark[i];
    if (diff > CELL_DIFF || (diff < -CELL_DIFF && !covered(i))) changed++;
  }
  return changed >= CHANGED_CELLS;
}
