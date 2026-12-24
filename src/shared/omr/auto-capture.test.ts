import { describe, expect, it } from "vitest";
import { ARMED, HELD, nextAuto, type AutoFrame, type AutoState } from "./auto-capture";
import { PRINT_CELLS } from "./page-change";

const corners = (shift = 0) => [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]].map(([x, y]) => [x + shift, y]);
const clear = (shift = 0): AutoFrame => ({ clear: true, corners: corners(shift) });
const none: AutoFrame = { clear: false };

/** Kareleri sırayla işler; çekim yapılan karelerin sırasını döner. */
function run(frames: AutoFrame[], start: AutoState = ARMED, ready = true) {
  let state = start;
  const captured: number[] = [];
  frames.forEach((frame, index) => {
    const next = nextAuto(state, frame, ready);
    state = next.state;
    if (next.capture) captured.push(index);
  });
  return { state, captured };
}

describe("otomatik çekim", () => {
  it("form üç kare net ve sabit kalınca bir kez çeker, kâğıt durdukça yeniden çekmez", () => {
    expect(run([clear(), clear(0.01), clear(0.02), clear(), clear(), clear(), clear()]).captured).toEqual([2]);
  });

  it("telefon hareket ederken ya da köşe bulanıkken saymayı baştan başlatır", () => {
    expect(run([clear(), clear(), clear(0.1), clear(0.1)]).captured).toEqual([]);
    expect(run([clear(), clear(), { clear: false, corners: corners() }, clear(), clear()]).captured).toEqual([]);
  });

  it("kâğıt değişince yeniden çeker; tek karelik kayıp kâğıt değişimi sayılmaz", () => {
    const page = [clear(), clear(), clear()];
    expect(run([...page, none, ...page, ...page]).captured).toEqual([2]);
    expect(run([...page, none, none, ...page]).captured).toEqual([2, 7]);
  });

  it("köşeler kaybolmadan başka kâğıt gelince yeniden çeker; aynı kâğıtta ve üstüne el gelince çekmez", () => {
    // `light`: kâğıdın o hücredeki parlaklığı
    const page = (marks: number[], light = 240): AutoFrame => ({ ...clear(), print: {
      dark: Float32Array.from({ length: PRINT_CELLS }, (_, i) => marks.includes(i) ? 1 : 0.1),
      light: new Float32Array(PRINT_CELLS).fill(240).fill(light, 0, PRINT_CELLS / 4),
    } });
    const first = page([1, 2, 3, 4]);
    const second = page([1, 12, 13, 14]);
    const faint = page([1]); // silik işaretler önizlemede hiç görünmeyebilir
    const covered = page([], 150);
    expect(run([first, first, first, second, second, second, second, second, second]).captured).toEqual([2, 7]);
    expect(run([first, first, first, faint, faint, faint, faint, faint]).captured).toEqual([2, 7]);
    expect(run([first, first, first, first, covered, covered, covered, covered, first]).captured).toEqual([2]);
    // Tek karelik fark ve bulanık kare kâğıt değişimi sayılmaz
    expect(run([first, first, first, second, first, second, first, first, first]).captured).toEqual([2]);
    expect(run([first, first, first, { ...second, clear: false }, { ...second, clear: false }, first, first, first]).captured).toEqual([2]);
  });

  it("önceki form okunurken beklemeye alır, okuma bitince çeker", () => {
    const waiting = run([clear(), clear(), clear(), clear()], ARMED, false);
    expect(waiting.captured).toEqual([]);
    expect(nextAuto(waiting.state, clear(), true)).toEqual({ state: HELD, capture: true });
  });
});
