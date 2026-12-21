/**
 * Optik form tarayıcı (saf TypeScript, bağımlılıksız). poc/engine/scan.py'nin port'u.
 *
 * Baseline'a göre farklar:
 * - 1a-4: soru satırlarının baskı halkalarına göre kayma düzeltmesi.
 * - 1a-5: halkaları doğrulanamayan soru `uncertain` olur; sütun/bölüm başında alias'a dayanıklı çapa araması.
 */
import { ID_CELL, MARKERS, VERSION_3_MARK, VERSION_4_MARK, VERSION_MARK, VERSION_SIZE, type Bubble, type FormVersion, type Layout } from "./layout";
import { decodeStudentId } from "./idcode";
import * as C from "./constants";
import { applyH, locatePage, type ImageLike } from "./page-geometry";
import { pixelGray } from "./photo-quality";

export type { ImageLike } from "./page-geometry";

export type BubbleState = { x: number; y: number; r: number; fill: number; marked: boolean };

export type QuestionRead = {
  /** İşaretlenen şık indeksleri */
  marked: number[];
  status: "ok" | "blank" | "multiple" | "uncertain";
  /** Yerel kontrastla görülen, öğretmenin doğrulayacağı silik izler. */
  lightMarks?: number[];
  bubbles: BubbleState[];
};

export type ScanResult = {
  markers: [number, number][];
  studentNo: string;
  studentBubbles: BubbleState[];
  /** "A" | "B" | "" (okunamadı / alan yok) */
  booklet: string;
  /** Formun görüntüdeki dönüklüğü (saat yönünde derece). Yön işareti yoksa 0 varsayılır. */
  rotation: 0 | 90 | 180 | 270;
  /** Yön işareti bulundu mu (eski formlarda yoktur). */
  oriented: boolean;
  /**
   * Numaranın kaynağı: "id" kişisel formun kimlik şeridi, "grid" numara kodlama alanı.
   * "invalid": şerit var ama sağlama tutmadı; numara boş bırakılır, elle girilmeli.
   */
  studentSource: "id" | "grid" | "invalid";
  studentIssue: "strip" | "grid" | null;
  questions: QuestionRead[];
  /** Kâğıttaki sürüm işaretinden okunan düzen sürümü */
  version: FormVersion;
  /** Fotoğraftan doğrulanan sınav kodu. Önceki baskılarda yoktur. */
  paperCode?: string;
};

type Pt = [number, number];
type Ctx = { img: ImageLike; h: number[]; r: number; angles: Pt[] };

/**
 * Halka çizgisinin grisi: r ± ALIGN_BORDER_BAND_MM radyal bantta en koyu örnek. İnce ve keskin çizgi
 * (ör. 6 px/mm'de 0,25 mm ≈ 1,5 px) tek noktadan örneklenince bazı açılarda çizginin yanına düşer.
 */
function borderGray(c: Ctx, bx: number, by: number, ca: number, sa: number): number | null {
  let best: number | null = null;
  for (const k of [-1, 0, 1]) {
    const rad = c.r + k * C.ALIGN_BORDER_BAND_MM;
    const g = pixelGray(c.img, ...applyH(c.h, bx + ca * rad, by + sa * rad));
    if (g === null) return null;
    if (best === null || g < best) best = g;
  }
  return best;
}

/**
 * Satırdaki baloncukların baskı halkası puanı: [doğrulanan baloncuk, ortalama kontrast].
 * band=false: boşluk doğrulaması için katı tek nokta örnekleme (gürültüde sahte halka üretmez).
 */
function rowRingScore(c: Ctx, qb: Bubble[], dx: number, dy: number, band = true): [number, number] {
  const rOut = c.r + C.ALIGN_OUTER_OFFSET_MM;
  let valid = 0;
  let scoreSum = 0;
  for (const b of qb) {
    const bx = b.x + dx;
    const by = b.y + dy;
    let hits = 0;
    let diffSum = 0;
    for (const [ca, sa] of c.angles) {
      const gBorder = band ? borderGray(c, bx, by, ca, sa) : pixelGray(c.img, ...applyH(c.h, bx + ca * c.r, by + sa * c.r));
      const gOut = pixelGray(c.img, ...applyH(c.h, bx + ca * rOut, by + sa * rOut));
      if (gBorder !== null && gOut !== null) {
        const diff = gOut - gBorder;
        diffSum += diff;
        if (diff >= C.ALIGN_ANGLE_MIN_DIFF) hits++;
      }
    }
    if (hits >= C.ALIGN_MIN_RING_ANGLES) {
      valid++;
      scoreSum += diffSum / c.angles.length;
    }
  }
  if (valid < Math.min(C.ALIGN_MIN_BUBBLES, qb.length)) return [0, -1e9];
  return [valid, scoreSum / valid];
}

function hasRing(c: Ctx, x: number, y: number): boolean {
  const rOut = c.r + C.ALIGN_OUTER_OFFSET_MM;
  let hits = 0;
  for (const [ca, sa] of c.angles) {
    const gBorder = pixelGray(c.img, ...applyH(c.h, x + ca * c.r, y + sa * c.r));
    const gOut = pixelGray(c.img, ...applyH(c.h, x + ca * rOut, y + sa * rOut));
    if (gBorder !== null && gOut !== null && gOut - gBorder >= C.ALIGN_ANGLE_MIN_DIFF) hits++;
  }
  return hits >= C.ALIGN_MIN_RING_ANGLES;
}

/** Tahmin edilen kayma etrafında izleme; zayıfsa tahmin ± ALIGN_MAX_SHIFT_MM tam arama. Dönüş: [dx, dy, doğrulandı]. */
function alignQuestionRow(c: Ctx, qb: Bubble[], predX: number, predY: number): [number, number, boolean] {
  if (!qb.length) return [predX, predY, false];
  const minReq = Math.min(C.ALIGN_MIN_BUBBLES, qb.length);
  const [baseValid, baseScore] = rowRingScore(c, qb, predX, predY);
  const maxS = C.ALIGN_MAX_SHIFT_MM;

  const runFull = (): [number, number, number, number] => {
    let bv = baseValid;
    let bs = baseScore;
    let bx = predX;
    let by = predY;
    for (let ix = -C.ALIGN_COARSE_RANGE; ix <= C.ALIGN_COARSE_RANGE; ix++) {
      const ox = ix * C.ALIGN_COARSE_STEP_MM;
      if (Math.abs(ox) > maxS) continue;
      for (let iy = -C.ALIGN_COARSE_RANGE; iy <= C.ALIGN_COARSE_RANGE; iy++) {
        const oy = iy * C.ALIGN_COARSE_STEP_MM;
        if (Math.abs(oy) > maxS || (ix === 0 && iy === 0)) continue;
        const [v, sc] = rowRingScore(c, qb, predX + ox, predY + oy);
        if (sc > bs) { bv = v; bs = sc; bx = predX + ox; by = predY + oy; }
      }
    }
    const cbx = bx;
    const cby = by;
    for (const ix of [-1, 0, 1]) {
      const fx = cbx + ix * C.ALIGN_FINE_STEP_MM;
      if (Math.abs(fx - predX) > maxS) continue;
      for (const iy of [-1, 0, 1]) {
        const fy = cby + iy * C.ALIGN_FINE_STEP_MM;
        if (Math.abs(fy - predY) > maxS || (ix === 0 && iy === 0)) continue;
        const [v, sc] = rowRingScore(c, qb, fx, fy);
        if (sc > bs) { bv = v; bs = sc; bx = fx; by = fy; }
      }
    }
    return [bv, bs, bx, by];
  };

  let bestValid = baseValid;
  let bestScore = baseScore;
  let bestX = predX;
  let bestY = predY;
  for (const ix of [-1, 0, 1]) {
    const fx = predX + ix * C.ALIGN_FINE_STEP_MM;
    for (const iy of [-1, 0, 1]) {
      if (ix === 0 && iy === 0) continue;
      const fy = predY + iy * C.ALIGN_FINE_STEP_MM;
      const [v, sc] = rowRingScore(c, qb, fx, fy);
      if (sc > bestScore) { bestValid = v; bestScore = sc; bestX = fx; bestY = fy; }
    }
  }
  if (bestValid < minReq || bestScore < C.ALIGN_TRACK_FALLBACK_SCORE) {
    [bestValid, bestScore, bestX, bestY] = runFull();
  }

  if (bestValid >= minReq && (baseValid < minReq || bestScore >= baseScore + C.ALIGN_MIN_GAIN)) return [bestX, bestY, true];
  if (baseValid >= minReq) return [predX, predY, true];
  return [predX, predY, false];
}

/**
 * Çapa satırı (sütun/bölüm başı) için alias'a dayanıklı arama. Pencere tahmin ± aralığın
 * ALIGN_ANCHOR_WINDOW katı (< 0,5); aday, bir satır yukarısında halka dizisi ya da şık dizisinin
 * dışındaki boş noktalarda (sideProbes) halka görülürse reddedilir.
 */
function anchorRow(c: Ctx, qb: Bubble[], pitch: number, pred: Pt, sideProbes: Pt[]): [number, number, boolean] {
  if (qb.length < 2 || pitch <= 0) return [pred[0], pred[1], false];
  const minReq = Math.min(C.ALIGN_MIN_BUBBLES, qb.length);
  const optDx = (qb[qb.length - 1].x - qb[0].x) / (qb.length - 1);
  const step = C.ALIGN_FINE_STEP_MM;
  const nx = Math.trunc((C.ALIGN_ANCHOR_WINDOW * optDx) / step);
  const ny = Math.trunc((C.ALIGN_ANCHOR_WINDOW * pitch) / step);
  let found = false;
  let bs = 0;
  let bx = 0;
  let by = 0;
  for (let iy = -ny; iy <= ny; iy++) {
    for (let ix = -nx; ix <= nx; ix++) {
      const cx = pred[0] + ix * step;
      const cy = pred[1] + iy * step;
      const [v, sc] = rowRingScore(c, qb, cx, cy);
      if (v < minReq) continue;
      // Python max((sc, cx, cy)) ile aynı sıralama: puan, sonra cx, sonra cy büyük olan.
      if (!found || sc > bs || (sc === bs && (cx > bx || (cx === bx && cy > by)))) {
        found = true; bs = sc; bx = cx; by = cy;
      }
    }
  }
  if (!found) return [pred[0], pred[1], false];
  const [vAbove] = rowRingScore(c, qb, bx, by - pitch, false);
  if (vAbove >= minReq) return [pred[0], pred[1], false];
  let sideHits = 0;
  for (const [px, py] of sideProbes) if (hasRing(c, px + bx, py + by)) sideHits++;
  if (sideHits >= C.ALIGN_ANCHOR_PROBE_MAX) return [pred[0], pred[1], false];
  return [bx, by, true];
}

/**
 * layoutFor: sürüme göre düzen (ör. `(v) => computeLayout({ ...spec, version: v })`). Tek bir düzen verilirse
 * kâğıttaki sürüm işaretine bakılmadan o kullanılır. outRowShifts verilirse soru başına mm kayması yazılır.
 */
export const VERSION_UNREADABLE = "Soru düzeni işareti okunamadı. Formun sol kenarını kadraja alıp tekrar çekin.";
export const ORIENT_UNREADABLE = "Yön işareti okunamadı. Formun sol üst köşesini kadraja alıp tekrar çekin.";

export function scanForm(
  img: ImageLike,
  layoutFor: Layout | ((v: FormVersion) => Layout),
  page = locatePage(img),
  outRowShifts?: Pt[],
): ScanResult {
  const { width: W, height: H } = img;
  const { dark, markers, matrix: h, oriented, rotation, sampleSquare: square } = page;
  const project = (x: number, y: number) => applyH(h, x, y);
  const verHalf = VERSION_SIZE * C.MARK_SAMPLE_SCALE;
  // 1a-7: tam olarak bir sürüm işareti dolu, diğerleri net boş olmalı; aksi hâlde sürüm tahmin edilmez.
  const fills: [FormVersion, number][] = [
    [4, square(h, VERSION_4_MARK, verHalf)],
    [3, square(h, VERSION_3_MARK, verHalf)],
    [2, square(h, VERSION_MARK, verHalf)],
  ];
  const on = fills.filter(([, f]) => f >= C.VERSION_FILL_T).map(([v]) => v);
  const ambiguous = on.length > 1 || fills.some(([, f]) => f > C.VERSION_CLEAR_T && f < C.VERSION_FILL_T);
  if (ambiguous && typeof layoutFor === "function") throw new Error(VERSION_UNREADABLE);
  const version: FormVersion = on.length ? on[0] : 1;
  const layout = typeof layoutFor === "function" ? layoutFor(version) : layoutFor;
  const R = layout.r;
  const pxPerMm = Math.hypot(markers[1][0] - markers[0][0], markers[1][1] - markers[0][1]) / (MARKERS[1][0] - MARKERS[0][0]);

  const rr = R * C.BUBBLE_RADIUS_FACTOR;
  const steps = C.BUBBLE_STEPS;
  const offsets: Pt[] = [];
  for (let i = 0; i < steps; i++) {
    const dx = (i / (steps - 1) - 0.5) * 2 * rr;
    for (let j = 0; j < steps; j++) {
      const dy = (j / (steps - 1) - 0.5) * 2 * rr;
      if (dx * dx + dy * dy <= rr * rr) offsets.push([dx, dy]);
    }
  }
  const measure = (bx: number, by: number): BubbleState => {
    let hit = 0;
    for (const [dx, dy] of offsets) {
      const [px, py] = project(bx + dx, by + dy);
      const ix = Math.round(px);
      const iy = Math.round(py);
      if (ix >= 0 && iy >= 0 && ix < W && iy < H && dark[iy * W + ix]) hit++;
    }
    const [cx, cy] = project(bx, by);
    const fill = offsets.length ? hit / offsets.length : 0;
    return { x: cx, y: cy, r: R * pxPerMm, fill, marked: fill >= C.BUBBLE_MARK_T };
  };

  const ctx: Ctx = {
    img,
    h,
    r: R,
    angles: Array.from({ length: C.ALIGN_ANGLES }, (_, i): Pt => [Math.cos((i * 2 * Math.PI) / C.ALIGN_ANGLES), Math.sin((i * 2 * Math.PI) / C.ALIGN_ANGLES)]),
  };

  // Satır aralığı ve çapa satırları (1a-5): bir satır aralığı yukarısında baloncuk yoksa satır çapadır.
  const qLayout = layout.questions;
  const dys: number[] = [];
  for (let i = 1; i < qLayout.length; i++) {
    if (!qLayout[i - 1].length || !qLayout[i].length) continue;
    const a = qLayout[i - 1][0];
    const b = qLayout[i][0];
    if (Math.abs(b.x - a.x) < 1e-6 && b.y > a.y) dys.push(b.y - a.y);
  }
  dys.sort((p, q) => p - q);
  const pitch = dys.length ? dys[Math.floor(dys.length / 2)] : 0;
  const centres: Pt[] = [];
  for (const qb of qLayout) for (const b of qb) centres.push([b.x, b.y]);
  for (const col of layout.student) for (const b of col) centres.push([b.x, b.y]);
  for (const b of layout.booklet) centres.push([b.x, b.y]);
  const hasCentre = (ax: number, ay: number) => centres.some(([x, y]) => Math.abs(x - ax) < R && Math.abs(y - ay) < R);
  const isAnchor = (qb: Bubble[]) => pitch > 0 && qb.length >= 2 && !qb.some((b) => hasCentre(b.x, b.y - pitch));
  const sideProbesFor = (qi: number): Pt[] => {
    const out: Pt[] = [];
    const x0 = qLayout[qi][0].x;
    for (let k = 0; k < C.ALIGN_ANCHOR_PROBE_ROWS; k++) {
      const j = qi + k;
      if (j >= qLayout.length || qLayout[j].length < 2) break;
      const qj = qLayout[j];
      if (Math.abs(qj[0].x - x0) > 1e-6) break;
      const d = (qj[qj.length - 1].x - qj[0].x) / (qj.length - 1);
      const probes: Pt[] = [[qj[0].x - d, qj[0].y], [qj[qj.length - 1].x + d, qj[qj.length - 1].y]];
      for (const [px, py] of probes) if (!hasCentre(px, py)) out.push([px, py]);
    }
    return out;
  };
  const confirmed: [number, number, number, number][] = [];
  const nearestShift = (x: number, y: number): Pt => {
    if (!confirmed.length) return [0, 0];
    let best = confirmed[0];
    let bd = (best[0] - x) ** 2 + (best[1] - y) ** 2;
    for (const t of confirmed) {
      const d = (t[0] - x) ** 2 + (t[1] - y) ** 2;
      if (d < bd) { bd = d; best = t; }
    }
    return [best[2], best[3]];
  };

  let prevDx = 0;
  let prevDy = 0;
  let chainOk = false;
  let prevColX: number | null = null;
  let prevRowY: number | null = null;

  let rowsTotal = 0;
  let rowsUnaligned = 0;
  const qReads: QuestionRead[] = qLayout.map((qb, qi) => {
    let dx = 0;
    let dy = 0;
    let aligned = true;
    if (qb.length) {
      const q0x = qb[0].x;
      const q0y = qb[0].y;
      const newColumn = prevColX === null || prevRowY === null
        || Math.abs(q0x - prevColX) > C.ALIGN_NEW_COLUMN_DX_MM || Math.abs(q0y - prevRowY) > C.ALIGN_NEW_COLUMN_DY_MM;
      if (newColumn) chainOk = false;
      aligned = false;
      dx = prevDx;
      dy = prevDy;
      if (isAnchor(qb)) {
        const pred: Pt = chainOk ? [prevDx, prevDy] : nearestShift(q0x, q0y);
        [dx, dy, aligned] = anchorRow(ctx, qb, pitch, pred, sideProbesFor(qi));
        if (aligned) chainOk = true;
        else { dx = prevDx; dy = prevDy; }
      }
      if (!aligned && chainOk) [dx, dy, aligned] = alignQuestionRow(ctx, qb, prevDx, prevDy);
      if (aligned) {
        prevDx = dx;
        prevDy = dy;
        confirmed.push([q0x, q0y, dx, dy]);
      }
      prevColX = q0x;
      prevRowY = q0y;
    }
    if (qb.length) {
      rowsTotal++;
      if (!aligned) rowsUnaligned++;
    }
    if (outRowShifts) outRowShifts.push([dx, dy]);

    const bubbles = qb.map((b) => measure(b.x + dx, b.y + dy));
    const marked = bubbles.flatMap((b, k) => (b.marked ? [k] : []));
    const maxFill = Math.max(0, ...bubbles.map((b) => b.fill));
    let status: QuestionRead["status"] = "ok";
    if (marked.length > 1) status = "multiple";
    else if (marked.length === 0) status = maxFill >= C.BUBBLE_UNSURE_T ? "uncertain" : "blank";
    else if (bubbles.some((bubble, index) => index !== marked[0] && bubble.fill >= C.BUBBLE_UNSURE_T)) status = "uncertain";
    // 1a-5 güvenlik kapısı: baloncuk konumu doğrulanamadı; okuma öğretmene gider.
    if (!aligned) status = "uncertain";
    return { marked, status, bubbles };
  });
  // 1a-7 düzen kapısı: seçilen düzen kâğıda uymuyor (ör. v1'de leke → v2).
  if (rowsTotal && rowsUnaligned > C.LAYOUT_UNALIGNED_MAX * rowsTotal) throw new Error(VERSION_UNREADABLE);

  /**
   * Kimlik alanları için kayma (1a-8): doğrulanmış soru satırlarından x'e göre doğrusal ara değer. Her sütundan
   * hedefe dikeyde en yakın satır alınır; ALIGN_FIELD_MAX_DIST_MM'den uzaktakiler kullanılmaz. Yoksa (0, 0).
   */
  const fieldShift = (x: number, y: number): Pt => {
    const perCol = new Map<number, [number, number, number]>();
    for (const [cx, cy, sdx, sdy] of confirmed) {
      const dist = Math.abs(cy - y);
      if (dist > C.ALIGN_FIELD_MAX_DIST_MM) continue;
      const prev = perCol.get(cx);
      if (!prev || dist < prev[0]) perCol.set(cx, [dist, sdx, sdy]);
    }
    if (!perCol.size) return [0, 0];
    const pts = [...perCol.entries()].map(([cx, v]) => [cx, v[1], v[2]] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    if (x <= pts[0][0]) return [pts[0][1], pts[0][2]];
    const last = pts[pts.length - 1];
    if (x >= last[0]) return [last[1], last[2]];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, dx0, dy0] = pts[i];
      const [x1, dx1, dy1] = pts[i + 1];
      if (x0 <= x && x <= x1) {
        const t = (x - x0) / (x1 - x0);
        return [dx0 + (dx1 - dx0) * t, dy0 + (dy1 - dy0) * t];
      }
    }
    return [0, 0];
  };
  const measureField = (b: { x: number; y: number }) => {
    const [fdx, fdy] = fieldShift(b.x, b.y);
    return measure(b.x + fdx, b.y + fdy);
  };

  // Kimlik şeridi: hücrelerden en az biri doluysa kişisel formdur ve numara yalnızca şeritten alınır.
  const idCells = layout.idStrip.map((c0) => {
    const [fdx, fdy] = fieldShift(c0.x, c0.y);
    const c = { x: c0.x + fdx, y: c0.y + fdy };
    const fill = square(h, [c.x, c.y], ID_CELL * C.ID_CELL_SAMPLE_SCALE);
    const [x, y] = project(c.x, c.y);
    return { x, y, r: (ID_CELL / 2) * pxPerMm, fill, marked: fill >= C.ID_CELL_FILL_T };
  });
  const hasStrip = idCells.some((c) => c.marked);
  const fromStrip = hasStrip ? decodeStudentId(idCells.map((c) => c.marked)) : null;

  let studentIssue: ScanResult["studentIssue"] = hasStrip && !fromStrip ? "strip" : null;
  const sBubbles: BubbleState[] = [];
  const digits: string[] = [];
  for (const sc of hasStrip ? [] : layout.student) {
    const col = sc.map(measureField);
    sBubbles.push(...col);
    let best = -1;
    col.forEach((b, d) => {
      if (b.marked && (best < 0 || b.fill > col[best].fill)) best = d;
    });
    if (col.some((bubble, digit) => digit !== best && bubble.fill >= C.BUBBLE_UNSURE_T)) studentIssue = "grid";
    digits.push(best >= 0 ? String(best) : " ");
  }
  if (digits.join("").trim().includes(" ")) studentIssue = "grid";
  let studentNo = digits.join("").replace(/ /g, "");

  const bk = layout.booklet.map(measureField);
  const bkMarked = bk.filter((b) => b.marked);
  const booklet = bkMarked.length === 1 && !bk.some((bubble) => bubble !== bkMarked[0] && bubble.fill >= C.BUBBLE_UNSURE_T)
    ? layout.booklet[bk.indexOf(bkMarked[0])].label : "";
  sBubbles.push(...bk);

  if (hasStrip) {
    studentNo = fromStrip ?? "";
    sBubbles.push(...idCells);
  }
  return {
    markers,
    studentNo,
    studentBubbles: sBubbles,
    booklet,
    questions: qReads,
    rotation,
    version: layout.version,
    oriented,
    studentSource: hasStrip ? (fromStrip ? "id" : "invalid") : "grid",
    studentIssue,
  };
}
