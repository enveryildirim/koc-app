import { describe, expect, it } from "vitest";
import { ARMED, HELD, nextAuto, type AutoFrame, type AutoState } from "./auto-capture";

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

  it("önceki form okunurken beklemeye alır, okuma bitince çeker", () => {
    const waiting = run([clear(), clear(), clear(), clear()], ARMED, false);
    expect(waiting.captured).toEqual([]);
    expect(nextAuto(waiting.state, clear(), true)).toEqual({ state: HELD, capture: true });
  });
});
