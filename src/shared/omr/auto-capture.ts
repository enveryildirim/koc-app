import { pageChanged, type PagePrint } from "./page-change";

/**
 * Otomatik çekimin kararı (saf): canlı önizlemenin her karesi buradan geçer.
 *
 * - `armed`: form bekleniyor. Köşeler STEADY_FRAMES kare boyunca net ve yerinde kalınca çekilir.
 * - `held`: form çekildi. Kâğıt değişene kadar yeniden çekilmez: ya köşeler LOST_FRAMES kare görünmez ya da köşeler
 *   görünürken kâğıdın içeriği CHANGED_FRAMES kare farklı kalır (üst üste duran formlarda üstteki alınınca).
 *
 * Kâğıt oynadığı için yanlışlıkla ikinci kez çekilirse kayıt çoğalmaz: aynı okuma `session > repeatOf` ile ayıklanır.
 */
export const PREVIEW_INTERVAL_MS = 250;
export const STEADY_FRAMES = 3;
export const LOST_FRAMES = 2;
export const CHANGED_FRAMES = 2;
/** İki kare arasında köşenin en çok kayması (görüntü kenarına oranla). */
const STEADY_SHIFT = 0.025;
/** Okunamayan kâğıt kendiliğinden en çok bu kadar çekilir; sonra kâğıdın değişmesi ya da düğme beklenir. */
export const MAX_AUTO_TRIES = 3;

export type AutoFrame = { clear: boolean; corners?: number[][]; print?: PagePrint };
export type AutoState = {
  phase: "armed" | "held"; steady: number; lost: number; corners?: number[][];
  /** `held`: çekilen kâğıdın içeriği ve kaç karedir farklı göründüğü */
  print?: PagePrint; changed?: number;
};

export const ARMED: AutoState = { phase: "armed", steady: 0, lost: 0 };
export const HELD: AutoState = { phase: "held", steady: 0, lost: 0 };

function still(before: number[][] | undefined, now: number[][]) {
  return !!before && now.every(([x, y], i) => Math.hypot(x - before[i][0], y - before[i][1]) <= STEADY_SHIFT);
}

/** `ready`: çekim yapılabilir mi (önceki form hâlâ okunuyorsa hayır; sabit kalan form okuma bitince çekilir). */
export function nextAuto(state: AutoState, frame: AutoFrame, ready: boolean): { state: AutoState; capture: boolean } {
  if (state.phase === "held") {
    const lost = frame.corners ? 0 : state.lost + 1;
    // Bulanık karede içerik güvenilir değildir; sayım olduğu yerde kalır.
    const before = state.changed ?? 0;
    const changed = !frame.clear || !frame.print || !state.print ? before : pageChanged(state.print, frame.print) ? before + 1 : 0;
    if (lost >= LOST_FRAMES || changed >= CHANGED_FRAMES) return { state: ARMED, capture: false };
    return { state: { ...HELD, lost, print: state.print, changed }, capture: false };
  }
  if (!frame.clear || !frame.corners) return { state: ARMED, capture: false };
  const steady = still(state.corners, frame.corners) ? state.steady + 1 : 1;
  if (steady >= STEADY_FRAMES && ready) return { state: { ...HELD, print: frame.print }, capture: true };
  return { state: { phase: "armed", steady: Math.min(steady, STEADY_FRAMES), lost: 0, corners: frame.corners }, capture: false };
}
