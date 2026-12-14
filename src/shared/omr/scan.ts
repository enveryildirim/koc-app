/**
 * Optik form tarayıcı (saf TypeScript, bağımlılıksız).
 *
 * 1. Gri tonlama + uyarlamalı eşikleme (gölgeli fotoğraflara dayanıklı)
 * 2. Bağlı bileşen analizi ile 4 köşe karesini bulma
 * 3. Yön: dört olası yönelimden yön işaretinin (ORIENT_MARK) dolu göründüğünü seçme
 * 4. Form (mm) → görüntü (px) homografisi; sol kenardaki işaretin konumundan düzen sürümünü bulma
 * 5. Her baloncukta koyu piksel oranını ölçme; kimlik şeridi varsa numarayı oradan okuma
 */
import { ID_CELL, Layout, MARKERS, VERSION_3_MARK, VERSION_4_MARK, VERSION_MARK, VERSION_SIZE, type FormVersion } from "./layout";
import { applyH, locatePage, type ImageLike } from "./page-geometry";
import { decodeStudentId } from "./idcode";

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

const MARK_T = 0.45;
const UNSURE_T = 0.25;

/**
 * layoutFor: sürüme göre düzen (ör. `(v) => computeLayout({ ...spec, version: v })`). Tek bir düzen verilirse
 * kâğıttaki sürüm işaretine bakılmadan o kullanılır.
 */
export function scanForm(img: ImageLike, layoutFor: Layout | ((v: FormVersion) => Layout), page = locatePage(img)): ScanResult {
  const { width: W, height: H } = img;
  const { dark, markers, matrix: h, oriented, rotation, sampleSquare: square } = page;
  const project = (x: number, y: number) => applyH(h, x, y);
  let version: FormVersion = 1;
  if (square(h, VERSION_4_MARK, VERSION_SIZE * 0.3) >= 0.6) version = 4;
  else if (square(h, VERSION_3_MARK, VERSION_SIZE * 0.3) >= 0.6) version = 3;
  else if (square(h, VERSION_MARK, VERSION_SIZE * 0.3) >= 0.6) version = 2;
  const layout = typeof layoutFor === "function" ? layoutFor(version) : layoutFor;
  const R = layout.r;
  const pxPerMm = Math.hypot(markers[1][0] - markers[0][0], markers[1][1] - markers[0][1]) / (MARKERS[1][0] - MARKERS[0][0]);

  const measure = (bx: number, by: number): BubbleState => {
    let hit = 0;
    let total = 0;
    const rr = R * 0.62;
    const steps = 9;
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < steps; j++) {
        const dx = (i / (steps - 1) - 0.5) * 2 * rr;
        const dy = (j / (steps - 1) - 0.5) * 2 * rr;
        if (dx * dx + dy * dy > rr * rr) continue;
        const [px, py] = project(bx + dx, by + dy);
        const ix = Math.round(px);
        const iy = Math.round(py);
        total++;
        if (ix >= 0 && iy >= 0 && ix < W && iy < H && dark[iy * W + ix]) hit++;
      }
    }
    const [cx, cy] = project(bx, by);
    const fill = total ? hit / total : 0;
    return { x: cx, y: cy, r: R * pxPerMm, fill, marked: fill >= MARK_T };
  };

  const qReads: QuestionRead[] = layout.questions.map((qb) => {
    const bubbles = qb.map((b) => measure(b.x, b.y));
    const marked = bubbles.flatMap((b, k) => (b.marked ? [k] : []));
    const maxFill = Math.max(0, ...bubbles.map((b) => b.fill));
    let status: QuestionRead["status"] = "ok";
    if (marked.length > 1) status = "multiple";
    else if (marked.length === 0) status = maxFill >= UNSURE_T ? "uncertain" : "blank";
    else if (bubbles.some((bubble, index) => index !== marked[0] && bubble.fill >= UNSURE_T)) status = "uncertain";
    return { marked, status, bubbles };
  });

  // Kimlik şeridi: hücrelerden en az biri doluysa kişisel formdur ve numara yalnızca şeritten alınır
  // (kişisel formda numara alanının yerinde QR durur; orayı okumak yanlış numara verirdi).
  const idCells = layout.idStrip.map((c) => {
    const fill = square(h, [c.x, c.y], ID_CELL * 0.3);
    const [x, y] = project(c.x, c.y);
    return { x, y, r: (ID_CELL / 2) * pxPerMm, fill, marked: fill >= 0.5 };
  });
  const hasStrip = idCells.some((c) => c.marked);
  const fromStrip = hasStrip ? decodeStudentId(idCells.map((c) => c.marked)) : null;

  let studentNo = "";
  let studentIssue: ScanResult["studentIssue"] = hasStrip && !fromStrip ? "strip" : null;
  const sBubbles: BubbleState[] = [];
  const digits: string[] = [];
  for (const sc of hasStrip ? [] : layout.student) {
    const col = sc.map((b) => measure(b.x, b.y));
    sBubbles.push(...col);
    let best = -1;
    col.forEach((b, d) => {
      if (b.marked && (best < 0 || b.fill > col[best].fill)) best = d;
    });
    if (col.some((bubble, digit) => digit !== best && bubble.fill >= UNSURE_T)) studentIssue = "grid";
    digits.push(best >= 0 ? String(best) : " ");
  }
  if (digits.join("").trim().includes(" ")) studentIssue = "grid";
  studentNo = digits.join("").replace(/ /g, "");

  const bk = layout.booklet.map((b) => measure(b.x, b.y));
  const bkMarked = bk.filter((b) => b.marked);
  const booklet = bkMarked.length === 1 && !bk.some((bubble) => bubble !== bkMarked[0] && bubble.fill >= UNSURE_T)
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
