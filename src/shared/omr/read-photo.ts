/**
 * poc/engine/read_photo.py'nin TypeScript port'u.
 * 1a-3: QR bölgesi bilinear örneklenir; okunamazsa kontrast germe ve daha geniş/ince örnekleme ile yeniden denenir.
 */
import jsQR from "jsqr";
import QRCode from "qrcode";
import { decodeFormCode, encodeFormCode, FORM_CODE_MARK, FORM_CODE_MARK_SIZE, FORM_CODE_QR, WRONG_FORM } from "./form-code";
import { computeLayout, type Bubble, type FormSpec, type Layout } from "./layout";
import * as C from "./constants";
import { applyH, locatePage } from "./page-geometry";
import { photoQualityHint, pixelGray, pixelGrayBilinear } from "./photo-quality";
import { ORIENT_UNREADABLE, scanForm, VERSION_UNREADABLE, type ImageLike, type ScanResult } from "./scan";

export type PhotoReaderReply = { scan: ScanResult } | { error: string };

type Page = ReturnType<typeof locatePage>;

/** QR bölgesini form mm'sinden bilinear örnekler; görüntü dışı 255. Dönüş: [boyut, gri (float)]. */
function warpQr(image: ImageLike, h: number[], padding: number, scale: number): [number, Float64Array] {
  const { x, y, size } = FORM_CODE_QR;
  const dim = Math.round((size + padding * 2) * scale);
  const W = image.width;
  const H = image.height;
  const data = image.data;
  const g = (xx: number, yy: number) => {
    const i = (yy * W + xx) * 4;
    return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  };
  const out = new Float64Array(dim * dim).fill(255);
  for (let row = 0; row < dim; row++) {
    const wy = y - padding + row / scale;
    for (let col = 0; col < dim; col++) {
      const wx = x - padding + col / scale;
      const den = h[6] * wx + h[7] * wy + h[8];
      const px = (h[0] * wx + h[1] * wy + h[2]) / den;
      const py = (h[3] * wx + h[4] * wy + h[5]) / den;
      if (!Number.isFinite(px) || !Number.isFinite(py) || px < 0 || py < 0 || px > W - 1 || py > H - 1) continue;
      const x0 = Math.floor(px);
      const y0 = Math.floor(py);
      const x1 = Math.min(W - 1, x0 + 1);
      const y1 = Math.min(H - 1, y0 + 1);
      const fx = px - x0;
      const fy = py - y0;
      const top = g(x0, y0) * (1 - fx) + g(x1, y0) * fx;
      const bot = g(x0, y1) * (1 - fx) + g(x1, y1) * fx;
      out[row * dim + col] = top * (1 - fy) + bot * fy;
    }
  }
  return [dim, out];
}

/** numpy.percentile (doğrusal ara değer) karşılığı. */
function percentile(sorted: Float64Array, p: number) {
  const pos = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(sorted.length - 1, lo + 1);
  const t = pos - lo;
  const a = sorted[lo];
  const b = sorted[hi];
  const d = b - a;
  // numpy _lerp: t >= 0,5 ise b - d·(1 − t)
  return t >= 0.5 ? b - d * (1 - t) : a + d * t;
}

function stretch(mat: Float64Array): Float64Array {
  const sorted = Float64Array.from(mat).sort();
  const lo = percentile(sorted, C.QR_STRETCH_LO_PCT);
  const hi = percentile(sorted, C.QR_STRETCH_HI_PCT);
  if (hi - lo < C.QR_STRETCH_MIN_RANGE) return mat;
  const span = hi - lo;
  return mat.map((v) => ((v - lo) * 255) / span);
}

/** Uint8ClampedArray ataması numpy.rint + clip ile aynı yuvarlar (yarımlar çifte). */
function decodeQr(dim: number, mat: Float64Array): string {
  const rgba = new Uint8ClampedArray(dim * dim * 4);
  for (let i = 0; i < dim * dim; i++) {
    const v = mat[i];
    rgba[i * 4] = v;
    rgba[i * 4 + 1] = rgba[i * 4];
    rgba[i * 4 + 2] = rgba[i * 4];
    rgba[i * 4 + 3] = 255;
  }
  return jsQR(rgba, dim, dim, { inversionAttempts: "dontInvert" })?.data ?? "";
}

const QR_MODES = ["g", "n", "p"] as const;
type QrMode = (typeof QR_MODES)[number];

/**
 * 1a-12: QR modül merkezlerini (3×3 piksel ortalaması) örnekler, beklenen sınavın g/n/p matrisleriyle karşılaştırır.
 * Eşik her şablonun işlev modüllerinden (bulucu, zamanlama, biçim) gelir; puan = veri modüllerinde uyum oranı.
 */
function matchQrTemplate(dim: number, mat: Float64Array, examCode: string): QrMode | null {
  const scores: number[] = [];
  for (const mode of QR_MODES) {
    const m = QRCode.create(encodeFormCode(examCode, mode), { errorCorrectionLevel: "M" }).modules as unknown as {
      size: number; data: Uint8Array; reservedBit: Uint8Array;
    };
    const n = m.size;
    const ms = FORM_CODE_QR.size / n;
    const vals = new Float64Array(n * n);
    for (let r = 0; r < n; r++) {
      const cy = Math.round((C.QR_PADDING_MM + (r + 0.5) * ms) * C.QR_SCALE);
      for (let c = 0; c < n; c++) {
        const cx = Math.round((C.QR_PADDING_MM + (c + 0.5) * ms) * C.QR_SCALE);
        let acc = 0;
        for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) acc += mat[(cy + dy) * dim + cx + dx];
        vals[r * n + c] = acc / 9;
      }
    }
    let darkSum = 0, lightSum = 0, darkN = 0, lightN = 0;
    for (let i = 0; i < n * n; i++) {
      if (!m.reservedBit[i]) continue;
      if (m.data[i]) { darkSum += vals[i]; darkN++; } else { lightSum += vals[i]; lightN++; }
    }
    if (!darkN || !lightN) { scores.push(0); continue; }
    const dark = darkSum / darkN;
    const light = lightSum / lightN;
    if (dark >= light) { scores.push(0); continue; }
    const th = (dark + light) / 2;
    let agree = 0, total = 0;
    for (let i = 0; i < n * n; i++) {
      if (m.reservedBit[i]) continue;
      total++;
      if ((vals[i] < th) === Boolean(m.data[i])) agree++;
    }
    scores.push(total ? agree / total : 0);
  }
  let best = 0;
  for (let i = 1; i < scores.length; i++) if (scores[i] > scores[best]) best = i;
  let second = 0;
  for (let i = 0; i < scores.length; i++) if (i !== best && scores[i] > second) second = scores[i];
  return scores[best] >= C.QR_TEMPLATE_MIN && scores[best] - second >= C.QR_TEMPLATE_MARGIN ? QR_MODES[best] : null;
}

function readFormCode(image: ImageLike, page: Page, examCode: string) {
  const [dim, base] = warpQr(image, page.matrix, C.QR_PADDING_MM, C.QR_SCALE);
  let code = decodeQr(dim, base);
  let paper = decodeFormCode(code);
  if (!paper) {
    code = decodeQr(dim, stretch(base));
    paper = decodeFormCode(code);
  }
  if (!paper) {
    const [dim2, retry] = warpQr(image, page.matrix, C.QR_RETRY_PADDING_MM, C.QR_RETRY_SCALE);
    code = decodeQr(dim2, stretch(retry));
    paper = decodeFormCode(code);
  }
  if (paper && paper.examCode !== examCode) throw new Error(WRONG_FORM);
  if (!paper && page.sampleSquare(page.matrix, FORM_CODE_MARK, FORM_CODE_MARK_SIZE * C.MARK_SAMPLE_SCALE) >= C.FORM_CODE_MARK_FILL_T) {
    // 1a-12: QR çözülemedi ama form kodlu. Beklenen sınavın şablonlarıyla eşleşirse kabul edilir;
    // başka bir sınavın QR'ı eşiğe ulaşamaz (bkz. QR_TEMPLATE_MIN), hata korunur.
    const mode = matchQrTemplate(dim, base, examCode);
    if (mode) return { examCode, mode, code: encodeFormCode(examCode, mode) };
    throw new Error("Sınav kodu okunamadı. Kodun tamamı görünecek şekilde tekrar çekin.");
  }
  return paper && { ...paper, code };
}

// Bir kalem izi yalnızca incelemeye aday olur. İç çemberi birden çok yönde örnekleyerek basılı harfi eleriz.
function hasLightMark(gray: (x: number, y: number) => number | null, bubble: { x: number; y: number }, radius: number) {
  const ring: number[] = [];
  const core: (number | null)[][] = [[], [], [], []];
  const [c0, c1] = C.LIGHT_CORE_DISTS;
  for (let i = 0; i < 16; i++) {
    const angle = ((i + 0.5) * Math.PI) / 8;
    const sample = (distance: number) => gray(bubble.x + Math.cos(angle) * radius * distance, bubble.y + Math.sin(angle) * radius * distance);
    const outside = sample(C.LIGHT_RING_DIST);
    if (outside !== null) ring.push(outside);
    core[Math.floor(i / 4)].push(sample(c0), sample(c1));
  }
  if (ring.length < C.LIGHT_MIN_RING) return false;
  ring.sort((a, b) => a - b);
  const paper = ring[Math.floor(ring.length / 2)];
  const threshold = Math.max(C.LIGHT_MIN_DIFF, paper * C.LIGHT_PAPER_FACTOR);
  return core.filter((sector) => sector.filter((s) => s !== null && paper - s >= threshold).length >= C.LIGHT_SECTOR_MIN_HITS).length
    >= C.LIGHT_MIN_SECTORS;
}

function longestCircularRun(flags: boolean[]) {
  const n = flags.length;
  if (flags.every(Boolean)) return n;
  let best = 0;
  let run = 0;
  for (let i = 0; i < 2 * n; i++) {
    if (flags[i % n]) { run++; if (run > best) best = run; } else run = 0;
  }
  return Math.min(best, n);
}

/**
 * Satır içi göreli iz (P0-4 bulgusu): kenara sıkışmış kısmi iz ve şıkkın etrafına çizilmiş halka. Her baloncukta
 * REL_ANGLES açıda iç kenar ve dış çevre (koyu olan) bilinear örneklenir; satırın açı bazında medyanı "tipik
 * baloncuk"tur. Medyandan eşik kadar koyu açıların en uzun ardışık yayı içte/dışta eşiği geçerse şık döner.
 */
function relativeMarks(gray: (x: number, y: number) => number | null, centres: { x: number; y: number }[], radius: number): number[] {
  const n = centres.length;
  if (n < C.REL_MIN_BUBBLES) return [];
  const trig: [number, number][] = [];
  for (let i = 0; i < C.REL_ANGLES; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / C.REL_ANGLES;
    trig.push([Math.cos(a), Math.sin(a)]);
  }
  const inner: (number | null)[][] = [];
  const outer: (number | null)[][] = [];
  const bright: number[] = [];
  for (const { x: bx, y: by } of centres) {
    const bIn: (number | null)[] = [];
    const bOut: (number | null)[] = [];
    for (const [ca, sa] of trig) {
      bIn.push(gray(bx + ca * radius * C.REL_INNER_DIST, by + sa * radius * C.REL_INNER_DIST));
      const vals = C.REL_OUTER_DISTS.map((d) => gray(bx + ca * radius * d, by + sa * radius * d));
      if (vals.every((v) => v !== null)) {
        const ok = vals as number[];
        bOut.push(Math.min(...ok));
        bright.push(Math.max(...ok));
      } else bOut.push(null);
    }
    inner.push(bIn);
    outer.push(bOut);
  }
  if (!bright.length) return [];
  bright.sort((a, b) => a - b);
  const thr = Math.max(C.LIGHT_MIN_DIFF, bright[Math.floor(bright.length / 2)] * C.LIGHT_PAPER_FACTOR);
  const darkFlags = (samples: (number | null)[][]) => {
    const flags = Array.from({ length: n }, () => new Array<boolean>(C.REL_ANGLES).fill(false));
    for (let k = 0; k < C.REL_ANGLES; k++) {
      const col = samples.map((b) => b[k]).filter((v): v is number => v !== null).sort((a, b) => a - b);
      if (col.length < C.REL_MIN_BUBBLES) continue;
      const ref = col[Math.floor(col.length / 2)];
      for (let b = 0; b < n; b++) {
        const v = samples[b][k];
        flags[b][k] = v !== null && ref - v >= thr;
      }
    }
    return flags;
  };
  const fi = darkFlags(inner);
  const fo = darkFlags(outer);
  const out: number[] = [];
  for (let b = 0; b < n; b++) {
    if (longestCircularRun(fi[b]) >= C.REL_INNER_MIN_ANGLES || longestCircularRun(fo[b]) >= C.REL_OUTER_MIN_ANGLES) out.push(b);
  }
  return out;
}

export function readPhoto(image: ImageLike, spec: FormSpec) {
  const page = locatePage(image);
  const hint = photoQualityHint(image, page);
  if (hint) throw new Error(hint);
  if (!page.oriented) throw new Error(ORIENT_UNREADABLE); // 1a-7: yön tahmin edilmez
  const paper = spec.examCode ? readFormCode(image, page, spec.examCode) : null;

  let layout: Layout | undefined;
  const rowShifts: [number, number][] = [];
  const scan = scanForm(image, (version) => {
    if (paper && version === 1) throw new Error(VERSION_UNREADABLE);
    layout = computeLayout({ ...spec, version, studentNumber: paper ? paper.mode === "g" : spec.studentNumber });
    return layout;
  }, page, rowShifts);
  if (paper) scan.paperCode = paper.code;
  if (paper?.mode === "p" && scan.studentSource !== "id") {
    scan.studentSource = "invalid";
    scan.studentIssue = "strip";
  }

  if (layout) {
    const { questions, r } = layout;
    const gray = (x: number, y: number) => pixelGray(image, ...applyH(page.matrix, x, y));
    const grayBilinear = (x: number, y: number) => pixelGrayBilinear(image, ...applyH(page.matrix, x, y));
    scan.questions.forEach((question, index) => {
      if (question.status === "multiple") return;
      const [dx, dy] = rowShifts[index] ?? [0, 0];
      const lightMarks = questions[index].flatMap((bubble: Bubble, choice) => (
        !question.bubbles[choice].marked && hasLightMark(gray, { x: bubble.x + dx, y: bubble.y + dy }, r) ? [choice] : []
      ));
      // Göreli iz yalnızca boş okunan satırda aranır: sessiz yanlış orada oluşur; işaretli satırdaki ikinci iz
      // hasLightMark'a kalır (kıvrımda baloncuk başına sapma yanlış alarm üretir).
      const rel = question.status === "blank"
        ? relativeMarks(grayBilinear, questions[index].map((b) => ({ x: b.x + dx, y: b.y + dy })), r)
        : [];
      for (const choice of rel) {
        if (!question.bubbles[choice].marked && !lightMarks.includes(choice)) lightMarks.push(choice);
      }
      lightMarks.sort((a, b) => a - b);
      if (lightMarks.length) {
        question.status = "uncertain";
        question.lightMarks = lightMarks;
      }
    });

    // 1a-9: boş okunan grid sütununda silik rakam varsa numara sessizce kısalmasın (kenar sütunu).
    // studentBubbles girdi pikseli uzayındadır; göreli iz sütun içinde aynı uzayda aranır.
    if (scan.studentSource === "grid" && scan.studentIssue == null) {
      const grayPx = (x: number, y: number) => pixelGrayBilinear(image, x, y);
      let k = 0;
      for (const colLayout of layout.student) {
        const col = scan.studentBubbles.slice(k, k + colLayout.length);
        k += colLayout.length;
        if (col.length && !col.some((b) => b.marked) && relativeMarks(grayPx, col, col[0].r).length) {
          scan.studentIssue = "grid";
          break;
        }
      }
    }
  }
  return scan;
}
