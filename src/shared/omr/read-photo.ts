import jsQR from "jsqr";
import { decodeFormCode, FORM_CODE_MARK, FORM_CODE_MARK_SIZE, FORM_CODE_QR, WRONG_FORM } from "./form-code";
import { computeLayout, type Bubble, type FormSpec, type Layout } from "./layout";
import { applyH, locatePage } from "./page-geometry";
import { photoQualityHint, pixelGray } from "./photo-quality";
import { scanForm, type ImageLike, type ScanResult } from "./scan";

export type PhotoReaderReply = { scan: ScanResult } | { error: string };

function readFormCode(image: ImageLike, page: ReturnType<typeof locatePage>, examCode: string) {
  const { x, y, size } = FORM_CODE_QR;
  const padding = 4.5;
  const scale = 6;
  const dimension = (size + padding * 2) * scale;
  const data = new Uint8ClampedArray(dimension * dimension * 4);
  for (let row = 0; row < dimension; row++) {
    for (let col = 0; col < dimension; col++) {
      const gray = pixelGray(image, ...applyH(page.matrix, x - padding + col / scale, y - padding + row / scale)) ?? 255;
      const index = (row * dimension + col) * 4;
      data[index] = data[index + 1] = data[index + 2] = gray;
      data[index + 3] = 255;
    }
  }
  const code = jsQR(data, dimension, dimension, { inversionAttempts: "dontInvert" })?.data ?? "";
  const paper = decodeFormCode(code);
  if (paper && paper.examCode !== examCode) throw new Error(WRONG_FORM);
  if (!paper && page.sampleSquare(page.matrix, FORM_CODE_MARK, FORM_CODE_MARK_SIZE * 0.3) >= 0.6) {
    throw new Error("Sınav kodu okunamadı. Kodun tamamı görünecek şekilde tekrar çekin.");
  }
  return paper && { ...paper, code };
}

// Bir kalem izi yalnızca incelemeye aday olur. İç çemberi birden çok yönde örnekleyerek basılı harfi eleriz.
function hasLightMark(gray: (x: number, y: number) => number | null, bubble: Bubble, radius: number) {
  const ring: number[] = [];
  const core: (number | null)[][] = [[], [], [], []];
  for (let i = 0; i < 16; i++) {
    const angle = (i + 0.5) * Math.PI / 8;
    const sample = (distance: number) => gray(bubble.x + Math.cos(angle) * radius * distance, bubble.y + Math.sin(angle) * radius * distance);
    const outside = sample(1.35);
    if (outside !== null) ring.push(outside);
    core[Math.floor(i / 4)].push(sample(0.43), sample(0.64));
  }
  if (ring.length < 12) return false;
  ring.sort((a, b) => a - b);
  const paper = ring[Math.floor(ring.length / 2)];
  const threshold = Math.max(22, paper * 0.14);
  return core.filter((sector) => sector.filter((sample) => sample !== null && paper - sample >= threshold).length >= 4).length >= 3;
}

export function readPhoto(image: ImageLike, spec: FormSpec) {
  const page = locatePage(image);
  const hint = photoQualityHint(image, page);
  if (hint) throw new Error(hint);
  const paper = spec.examCode ? readFormCode(image, page, spec.examCode) : null;

  let layout: Layout | undefined;
  const scan = scanForm(image, (version) => {
    if (paper && version === 1) throw new Error("Soru düzeni işareti okunamadı. Formun sol kenarını kadraja alıp tekrar çekin.");
    layout = computeLayout({ ...spec, version, studentNumber: paper ? paper.mode === "g" : spec.studentNumber });
    return layout;
  }, page);
  if (paper) scan.paperCode = paper.code;
  if (paper?.mode === "p" && scan.studentSource !== "id") {
    scan.studentSource = "invalid";
    scan.studentIssue = "strip";
  }

  if (layout) {
    const { questions, r } = layout;
    const gray = (x: number, y: number) => pixelGray(image, ...applyH(page.matrix, x, y));
    scan.questions.forEach((question, index) => {
      if (question.status === "multiple") return;
      const lightMarks = questions[index].flatMap((bubble, choice) => (
        !question.bubbles[choice].marked && hasLightMark(gray, bubble, r) ? [choice] : []
      ));
      if (lightMarks.length) {
        question.status = "uncertain";
        question.lightMarks = lightMarks;
      }
    });
  }
  return scan;
}
