/**
 * Sayfa konumlama: eşikleme, köşe kareleri, homografi ve yön.
 * poc/engine/page_geometry.py'nin TypeScript port'u (1a-2: dörtgen ve homografi alan doğrulaması).
 */
import { MARKERS, MARKER_SIZE, ORIENT_MARK, ORIENT_SIZE } from "./layout";
import * as C from "./constants";

export type ImageLike = { data: Uint8ClampedArray; width: number; height: number };

type Pt = [number, number];
export type SampleSquare = (hh: number[], center: Pt, half: number) => number;

/** İşaretli A4 sayfanın köşelerini, yönünü ve fotoğrafa koordinat dönüşümünü bulur. */
export function locatePage(img: ImageLike) {
  const { width: W, height: H } = img;
  const { dark, scratch } = binarize(img);
  const square = makeSampleSquare(dark, W, H);
  const found = findMarkers(dark, W, H, square, scratch);

  const orientHalf = ORIENT_SIZE * C.MARK_SAMPLE_SCALE;
  const options = [0, 1, 2, 3].map((k) => {
    const dst = MARKERS.map((_, i) => found[(i + k) % 4]);
    const hh = homography(MARKERS, dst);
    return { k, dst, hh, fill: square(hh, ORIENT_MARK, orientHalf) };
  });
  let best = options[0];
  for (const opt of options.slice(1)) if (opt.fill > best.fill) best = opt;
  let second = 0;
  for (const opt of options) if (opt !== best && opt.fill > second) second = opt.fill;
  // 1a-7: ikinci aday da dolu görünüyorsa (leke, şerit hücresi) yön belirsizdir.
  const oriented = best.fill >= C.ORIENT_FILL_T && best.fill - second >= C.ORIENT_MARGIN;
  const chosen = oriented ? best : options[0];
  return {
    dark,
    markers: chosen.dst,
    matrix: chosen.hh,
    oriented,
    rotation: ((chosen.k * 90) % 360) as 0 | 90 | 180 | 270,
    sampleSquare: square,
  };
}

function makeSampleSquare(dark: Uint8Array, W: number, H: number): SampleSquare {
  const steps = C.SQUARE_STEPS;
  const offsets: number[] = [];
  for (let i = 0; i < steps; i++) offsets.push((i / (steps - 1)) * 2 - 1);
  return (hh, [cx, cy], half) => {
    let hit = 0;
    let total = 0;
    for (const oi of offsets) {
      for (const oj of offsets) {
        const [px, py] = applyH(hh, cx + oi * half, cy + oj * half);
        total++;
        const ix = Math.round(px);
        const iy = Math.round(py);
        if (ix >= 0 && iy >= 0 && ix < W && iy < H && dark[iy * W + ix]) hit++;
      }
    }
    return total ? hit / total : 0;
  };
}

/* --------------------------------- Eşikleme --------------------------------- */

/**
 * 1b-3: gri görüntü tutulmaz (parlaklık aynı ifadeyle iki kez hesaplanır); integral tamponu
 * eşiklemeden sonra bileşen taraması için `scratch` olarak geri verilir. Kararlar bit düzeyinde aynıdır.
 */
function binarize(img: ImageLike): { dark: Uint8Array; scratch: ArrayBuffer } {
  const { data, width: W, height: H } = img;
  const integ = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0, i = y * W * 4; x < W; x++, i += 4) {
      row += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      integ[(y + 1) * (W + 1) + x + 1] = integ[y * (W + 1) + x + 1] + row;
    }
  }
  const half = Math.max(C.BINARIZE_MIN_HALF, Math.round(W / C.BINARIZE_WIN_DIV));
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - half);
    const y1 = Math.min(H, y + half + 1);
    for (let x = 0, i = y * W * 4; x < W; x++, i += 4) {
      const x0 = Math.max(0, x - half);
      const x1 = Math.min(W, x + half + 1);
      const sum =
        integ[y1 * (W + 1) + x1] - integ[y0 * (W + 1) + x1] - integ[y1 * (W + 1) + x0] + integ[y0 * (W + 1) + x0];
      const mean = sum / ((x1 - x0) * (y1 - y0));
      const g = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      out[y * W + x] = g < mean * C.BINARIZE_MEAN_FACTOR && g < C.BINARIZE_MAX_GRAY ? 1 : 0;
    }
  }
  return { dark: out, scratch: integ.buffer };
}

/* ------------------------------ Köşe işaretleri ------------------------------ */

type Blob = { area: number; cx: number; cy: number; fill: number };

function polygonArea(pts: Pt[]): number {
  let acc = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    acc += x1 * y2 - x2 * y1;
  }
  return Math.abs(acc) * 0.5;
}

/** 4-bağlı bileşenler (ilk pikselin tarama sırasına göre); alan, uzama ve moment doluluğu filtresiyle köşe adayları. */
function markerBlobs(dark: Uint8Array, W: number, H: number, scratch: ArrayBuffer): Blob[] {
  // Integral tamponu (8·(W+1)·(H+1) bayt) yığın (4·W·H) + ziyaret (W·H) için yeterli.
  const stack = new Int32Array(scratch, 0, W * H);
  const seen = new Uint8Array(scratch, 4 * W * H, W * H).fill(0);
  const minArea = W * H * C.MARKER_MIN_AREA_RATIO;
  const maxArea = W * H * C.MARKER_MAX_AREA_RATIO;
  const blobs: Blob[] = [];
  for (let start = 0; start < W * H; start++) {
    if (!dark[start] || seen[start]) continue;
    let sp = 0;
    stack[sp++] = start;
    seen[start] = 1;
    let area = 0;
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    let minX = W;
    let maxX = 0;
    let minY = H;
    let maxY = 0;
    while (sp) {
      const p = stack[--sp];
      const x = p % W;
      const y = (p - x) / W;
      area++;
      sx += x;
      sy += y;
      sxx += x * x;
      syy += y * y;
      sxy += x * y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (x > 0 && dark[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack[sp++] = p - 1; }
      if (x < W - 1 && dark[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack[sp++] = p + 1; }
      if (y > 0 && dark[p - W] && !seen[p - W]) { seen[p - W] = 1; stack[sp++] = p - W; }
      if (y < H - 1 && dark[p + W] && !seen[p + W]) { seen[p + W] = 1; stack[sp++] = p + W; }
    }
    if (area < minArea || area > maxArea) continue;
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const fill = area / (bw * bh);
    // Dönmeden bağımsız şekil ölçütü (1a-10): ikinci moment kovaryansı.
    const cx = sx / area;
    const cy = sy / area;
    const vx = sxx / area - cx * cx;
    const vy = syy / area - cy * cy;
    const cxy = sxy / area - cx * cy;
    const det = vx * vy - cxy * cxy;
    if (det <= 0) continue;
    const solidity = area / (12 * Math.sqrt(det)); // paralelkenar 1, elips ≈ 1,047, içi boş şekil << 1
    const halfTr = (vx + vy) * 0.5;
    const disc = Math.sqrt(Math.max(0, (vx - vy) * (vx - vy) * 0.25 + cxy * cxy));
    const lMin = halfTr - disc;
    if (lMin <= 0) continue;
    const elong = Math.sqrt((halfTr + disc) / lMin); // dikdörtgende uzun/kısa kenar oranı
    if (elong > C.MARKER_ASPECT_MAX || solidity < C.MARKER_SOLIDITY_MIN || solidity > C.MARKER_SOLIDITY_MAX) continue;
    blobs.push({ area, cx, cy, fill });
  }
  return blobs;
}

function findMarkers(dark: Uint8Array, W: number, H: number, sampler: SampleSquare, scratch: ArrayBuffer): Pt[] {
  let blobs = markerBlobs(dark, W, H, scratch);
  if (blobs.length < 4) {
    throw new Error("Köşe işaretleri bulunamadı. Formun dört köşesindeki siyah karelerin görüntüde net göründüğünden emin olun.");
  }
  // Kararlı sıralama (Python sorted ile aynı): büyükten küçüğe alan.
  blobs = blobs.map((b, i) => ({ b, i })).sort((p, q) => q.b.area - p.b.area || p.i - q.i).map((p) => p.b);
  if (blobs.length > C.MARKER_MAX_CANDIDATES) blobs = blobs.slice(0, C.MARKER_MAX_CANDIDATES);

  const markerHalf = MARKER_SIZE * 0.5;
  const markerCorners: Pt[][] = MARKERS.map(([mx, my]) => [
    [mx - markerHalf, my - markerHalf],
    [mx + markerHalf, my - markerHalf],
    [mx + markerHalf, my + markerHalf],
    [mx - markerHalf, my + markerHalf],
  ]);
  const markersW = MARKERS[1][0] - MARKERS[0][0];
  const markersH = MARKERS[2][1] - MARKERS[1][1];
  const a4Ar = Math.max(markersW, markersH) / Math.min(markersW, markersH);
  const expectedLin = MARKER_SIZE / Math.sqrt(markersW * markersH);
  const orientHalf = ORIENT_SIZE * C.MARK_SAMPLE_SCALE;
  const minEdgePx = Math.min(W, H) * C.QUAD_MIN_EDGE_RATIO;
  const inHalf = markerHalf * C.QUAD_MARKER_IN_SCALE;
  const quietDist = markerHalf + C.QUAD_MARKER_QUIET_OFFSET_MM;

  let bestScore = -Infinity;
  let bestQuad: Pt[] | null = null;
  const n = blobs.length;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) {
    const quad = [blobs[a], blobs[b], blobs[c], blobs[d]];
    const mx = (quad[0].cx + quad[1].cx + quad[2].cx + quad[3].cx) * 0.25;
    const my = (quad[0].cy + quad[1].cy + quad[2].cy + quad[3].cy) * 0.25;
    let ordered = quad
      .map((q, i) => ({ q, i, ang: Math.atan2(q.cy - my, q.cx - mx) }))
      .sort((p, r) => p.ang - r.ang || p.i - r.i)
      .map((p) => p.q);
    // Sol üstte (cx + cy en küçük) olacak şekilde döndür (eşitlikte ilk indeks).
    let startIdx = 0;
    for (let i = 1; i < 4; i++) if (ordered[i].cx + ordered[i].cy < ordered[startIdx].cx + ordered[startIdx].cy) startIdx = i;
    if (startIdx !== 0) ordered = ordered.slice(startIdx).concat(ordered.slice(0, startIdx));

    // 1. Dışbükeylik
    let convex = true;
    for (let i = 0; i < 4; i++) {
      const p0 = ordered[i];
      const p1 = ordered[(i + 1) % 4];
      const p2 = ordered[(i + 2) % 4];
      if ((p1.cx - p0.cx) * (p2.cy - p1.cy) - (p1.cy - p0.cy) * (p2.cx - p1.cx) <= 0) { convex = false; break; }
    }
    if (!convex) continue;

    // 2. Kenar uzunluğu, karşı kenar oranı ve A4 en-boy oranı
    const edges = [0, 1, 2, 3].map((i) => Math.hypot(ordered[(i + 1) % 4].cx - ordered[i].cx, ordered[(i + 1) % 4].cy - ordered[i].cy));
    if (Math.min(...edges) < minEdgePx) continue;
    const opp0 = Math.max(edges[0], edges[2]) / Math.min(edges[0], edges[2]);
    const opp1 = Math.max(edges[1], edges[3]) / Math.min(edges[1], edges[3]);
    if (opp0 > C.QUAD_OPP_EDGE_MAX_RATIO || opp1 > C.QUAD_OPP_EDGE_MAX_RATIO) continue;
    const avg0 = (edges[0] + edges[2]) * 0.5;
    const avg1 = (edges[1] + edges[3]) * 0.5;
    const ar = Math.max(avg0, avg1) / Math.min(avg0, avg1);
    if (ar < C.QUAD_ASPECT_MIN || ar > C.QUAD_ASPECT_MAX) continue;

    // 3. Kaba köşe kare boyutu oranı
    let sizeOk = true;
    for (let i = 0; i < 4; i++) {
      const localLen = Math.sqrt(edges[(i + 3) % 4] * edges[i]);
      const rel = Math.sqrt(ordered[i].area) / localLen / expectedLin;
      if (rel < C.QUAD_COARSE_SIZE_MIN || rel > C.QUAD_COARSE_SIZE_MAX) { sizeOk = false; break; }
    }
    if (!sizeOk) continue;

    // 4. Tam homografi projeksiyon alanı, iç doluluk / dış sessiz bölge ve yön puanı
    const pts: Pt[] = ordered.map((q) => [q.cx, q.cy]);
    const quadArea = polygonArea(pts);
    const meanFill = (ordered[0].fill + ordered[1].fill + ordered[2].fill + ordered[3].fill) * 0.25;
    const arPenalty = 0.5 * Math.abs(Math.log(ar / a4Ar));
    const areaBonus = 0.05 * Math.log(Math.max(1, quadArea));

    for (let k = 0; k < 4; k++) {
      const dst = [0, 1, 2, 3].map((i) => pts[(i + k) % 4]);
      const hh = homography(MARKERS, dst);
      let areaErr = 0;
      let projOk = true;
      for (let i = 0; i < 4 && projOk; i++) {
        const proj: Pt[] = [];
        for (const [cmx, cmy] of markerCorners[i]) {
          const p = applyH(hh, cmx, cmy);
          if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) { projOk = false; break; }
          proj.push(p);
        }
        if (!projOk) break;
        const projA = polygonArea(proj);
        if (!Number.isFinite(projA) || projA <= 0) { projOk = false; break; }
        const ratio = ordered[(i + k) % 4].area / projA;
        if (ratio < C.QUAD_PROJ_AREA_MIN || ratio > C.QUAD_PROJ_AREA_MAX) { projOk = false; break; }
        areaErr += Math.abs(Math.log(ratio));
      }
      if (!projOk) continue;

      let quietOk = true;
      for (const [qx, qy] of MARKERS) {
        if (sampler(hh, [qx, qy], inHalf) < C.QUAD_MARKER_MIN_IN_FILL) { quietOk = false; break; }
        let outDark = 0;
        let outTot = 0;
        for (const dd of [-1, 0, 1]) {
          for (const side of [-1, 1]) {
            const probes: Pt[] = [[qx + side * quietDist, qy + dd * markerHalf], [qx + dd * markerHalf, qy + side * quietDist]];
            for (const [rx, ry] of probes) {
              const [px, py] = applyH(hh, rx, ry);
              if (Number.isFinite(px) && Number.isFinite(py)) {
                const ix = Math.round(px);
                const iy = Math.round(py);
                if (ix >= 0 && ix < W && iy >= 0 && iy < H) {
                  outTot++;
                  if (dark[iy * W + ix]) outDark++;
                }
              }
            }
          }
        }
        if (outTot === 0 || outDark / outTot > C.QUAD_MARKER_MAX_OUT_DARK) { quietOk = false; break; }
      }
      if (!quietOk) continue;

      const orientFill = sampler(hh, ORIENT_MARK, orientHalf);
      const score = (orientFill >= C.ORIENT_FILL_T ? C.QUAD_ORIENT_BONUS : 0) - areaErr - arPenalty + 0.5 * meanFill + areaBonus;
      if (score > bestScore) {
        bestScore = score;
        bestQuad = pts;
      }
    }
  }
  if (!bestQuad) throw new Error("Dört köşe işaretinin tamamı bulunamadı.");
  return bestQuad;
}

/* -------------------------------- Homografi -------------------------------- */

export function homography(src: Pt[], dst: Pt[]): number[] {
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  const n = 8;
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]];
    const diag = A[c][c];
    if (diag === 0) return [NaN, NaN, NaN, NaN, NaN, NaN, NaN, NaN, 1];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = A[r][c] / diag;
      for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k];
    }
  }
  const h = A.map((row, i) => row[n] / row[i]);
  return [...h, 1];
}

export function applyH(h: number[], x: number, y: number): [number, number] {
  const w = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
}
