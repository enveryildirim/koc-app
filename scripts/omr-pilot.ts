import sharp from "sharp";
import { buildForm, computeLayout, PAGE_H, PAGE_W, type FormSpec, type FormVersion, type Prim } from "../src/shared/omr/layout";
import { scanForm, type BubbleState, type ImageLike } from "../src/shared/omr/scan";

// CPU üzerinde tekrarlanabilir sentetik optik deneyi. Eğitim örnekleri diske yazılmaz.
const scale = 3;
const width = PAGE_W * scale;
const height = PAGE_H * scale;
const questionCount = 30;
const choiceCount = 4;
const spec: FormSpec = {
  title: "Optik pilotu",
  brand: "DersTakip",
  studentNumber: false,
  questions: Array.from({ length: questionCount }, () => ({ choiceCount })),
};
const versions = [1, 2, 3, 4] as const;
const layoutFor = (version: FormVersion) => computeLayout({ ...spec, version });

type Random = () => number;
type Decision = number[] | null;
type MarkKind = "koyu" | "silik" | "kısmi" | "silinmiş";
type Mark = { kind: MarkKind; choice: number };
type Question = { marks: Mark[]; expected: number[] };
type Measured = Question & { current: Decision; features: number[][] };
type Dataset = { questions: Measured[]; rejected: number; sheets: number };

function randomFrom(seed: number): Random {
  let state = seed;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function between(random: Random, min: number, max: number) {
  return min + (max - min) * random();
}

function formShape(shape: Prim) {
  if (shape.kind === "line") {
    return `<line x1="${shape.x1}" y1="${shape.y1}" x2="${shape.x2}" y2="${shape.y2}" stroke="${shape.stroke}" stroke-width="${shape.sw}"/>`;
  }
  if (shape.kind === "text") return "";
  const paint = `fill="${shape.fill ?? "none"}" stroke="${shape.stroke ?? "none"}" stroke-width="${shape.sw ?? 0}"`;
  if (shape.kind === "rect") {
    return `<rect x="${shape.x}" y="${shape.y}" width="${shape.w}" height="${shape.h}" ${paint}/>`;
  }
  return `<circle cx="${shape.x}" cy="${shape.y}" r="${shape.r}" ${paint}/>`;
}

function sampleQuestion(random: Random): Question {
  const chance = random();
  const order = Math.floor(random() * choiceCount);
  const next = (order + 1 + Math.floor(random() * (choiceCount - 1))) % choiceCount;
  const marks: Mark[] = [];
  if (chance < 0.28) marks.push({ kind: "koyu", choice: order });
  else if (chance < 0.52) marks.push({ kind: "silik", choice: order });
  else if (chance < 0.68) marks.push({ kind: "kısmi", choice: order });
  else if (chance < 0.82) marks.push({ kind: "silinmiş", choice: order });
  else if (chance < 0.90) marks.push({ kind: "koyu", choice: order }, { kind: "silinmiş", choice: next });
  else if (chance < 0.95) marks.push({ kind: "koyu", choice: order }, { kind: "silik", choice: next });
  return { marks, expected: marks.filter((mark) => mark.kind !== "silinmiş").map((mark) => mark.choice).sort() };
}

function markShape(mark: MarkKind, x: number, y: number, r: number, random: Random) {
  const shades = { koyu: [28, 92], silik: [145, 224], kısmi: [66, 167], silinmiş: [147, 225] };
  const [min, max] = shades[mark];
  const tone = Math.round(between(random, min, max));
  const spread = mark === "kısmi" ? between(random, 0.31, 0.64) : between(random, 0.62, 0.92);
  const squash = mark === "silinmiş" ? between(random, 0.22, 0.90) : between(random, 0.80, 1);
  const offset = mark === "kısmi" || mark === "silinmiş" ? 0.43 : 0.13;
  const cx = x + r * between(random, -offset, offset);
  const cy = y + r * between(random, -offset, offset);
  return `<ellipse cx="${cx}" cy="${cy}" rx="${r * spread}" ry="${r * spread * squash}" fill="rgb(${tone},${tone},${tone})"/>`;
}

async function render(version: FormVersion, questions: Question[], random: Random, difficult: boolean): Promise<ImageLike> {
  const layout = layoutFor(version);
  const marks = questions.flatMap(({ marks }, index) => marks.map((mark) => {
    const { x, y } = layout.questions[index][mark.choice];
    return markShape(mark.kind, x, y, layout.r, random);
  }));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${PAGE_W} ${PAGE_H}">` +
    `<rect width="100%" height="100%" fill="white"/>${buildForm(spec, layout).map(formShape).join("")}${marks.join("")}</svg>`;
  const { data } = await sharp(Buffer.from(svg)).greyscale().raw().toBuffer({ resolveWithObject: true });
  if (data.length !== width * height) throw new Error("Sentetik formun piksel biçimi geçersiz.");

  const shadow = between(random, 0, difficult ? 0.37 : 0.23);
  const lightAngle = random();
  const noise = between(random, 1, difficult ? 12 : 6);
  const reverse = random() < 0.25;
  const rgba = new Uint8ClampedArray(data.length * 4);
  for (let row = 0; row < height; row++) {
    const rowShadow = shadow * (row / height) * lightAngle;
    for (let col = 0; col < width; col++) {
      const index = row * width + col;
      const exposure = 1 - rowShadow - shadow * (col / width) * (1 - lightAngle);
      const value = data[index] * exposure + between(random, -noise, noise);
      const target = 4 * (reverse ? data.length - 1 - index : index);
      rgba[target] = rgba[target + 1] = rgba[target + 2] = value;
      rgba[target + 3] = 255;
    }
  }
  return { data: rgba, width, height };
}

function bubbleFeatures(image: ImageLike, bubble: BubbleState) {
  const core: number[] = [];
  const outside: number[] = [];
  for (let dy = -8; dy <= 8; dy++) {
    for (let dx = -8; dx <= 8; dx++) {
      const radius = Math.hypot(dx, dy) / 5;
      if (radius > 1.6) continue;
      const x = Math.round(bubble.x + bubble.r * dx / 5);
      const y = Math.round(bubble.y + bubble.r * dy / 5);
      if (x < 0 || x >= image.width || y < 0 || y >= image.height) continue;
      const shade = image.data[4 * (y * image.width + x)];
      if (radius <= 0.75) core.push(shade);
      else if (radius >= 1.2) outside.push(shade);
    }
  }
  outside.sort((a, b) => a - b);
  const paper = outside[Math.floor(outside.length * 0.65)] ?? 255;
  const contrast = core.map((shade) => Math.max(0, (paper - shade) / Math.max(1, paper)));
  const mean = contrast.reduce((total, value) => total + value, 0) / contrast.length;
  return [mean, ...[0.08, 0.18, 0.32].map((cutoff) => contrast.filter((value) => value >= cutoff).length / contrast.length), bubble.fill];
}

async function dataset(sheets: number, seed: number, difficult = false): Promise<Dataset> {
  const random = randomFrom(seed);
  const measured: Measured[] = [];
  let rejected = 0;
  for (let sheet = 0; sheet < sheets; sheet++) {
    const version = versions[Math.floor(random() * versions.length)];
    const questions = Array.from({ length: questionCount }, () => sampleQuestion(random));
    const image = await render(version, questions, random, difficult);
    let scan;
    try {
      scan = scanForm(image, layoutFor);
    } catch {
      rejected++;
      continue;
    }
    if (!scan.oriented || scan.version !== version) {
      rejected++;
      continue;
    }
    scan.questions.forEach(({ marked, status, bubbles }, index) => measured.push({
      ...questions[index],
      current: status === "uncertain" || status === "multiple" ? null : marked,
      features: bubbles.map((bubble) => bubbleFeatures(image, bubble)),
    }));
  }
  return { questions: measured, rejected, sheets };
}

function train(questions: Measured[]) {
  const examples = questions.flatMap(({ expected, features }) => features.map((values, choice) => ({
    values: [1, ...values],
    label: Number(expected.includes(choice)),
  })));
  const weights = Array(examples[0].values.length).fill(0) as number[];
  const probability = (values: number[]) => 1 / (1 + Math.exp(-values.reduce((sum, value, index) => sum + value * weights[index], 0)));
  for (let epoch = 0; epoch < 200; epoch++) {
    const gradient = weights.map(() => 0);
    for (const { values, label } of examples) {
      const error = probability(values) - label;
      for (let index = 0; index < weights.length; index++) gradient[index] += error * values[index];
    }
    for (let index = 0; index < weights.length; index++) weights[index] -= 2 * gradient[index] / examples.length;
  }
  return (features: number[]) => probability([1, ...features]);
}

function decide(scores: number[], low: number, high: number): Decision {
  const marked = scores.flatMap((score, index) => (score >= high ? [index] : []));
  return marked.length > 1 || scores.some((score) => score >= low && score < high) ? null : marked;
}

function metrics(questions: Measured[], predict: (question: Measured, index: number) => Decision) {
  let wrong = 0, review = 0, missedFaint = 0;
  const formsWithErrors = new Set<number>();
  questions.forEach((question, index) => {
    const answers = predict(question, index);
    if (answers === null) review++;
    else if (answers.join(",") !== question.expected.join(",")) {
      wrong++;
      formsWithErrors.add(Math.floor(index / questionCount));
      if (question.marks.some((mark) => mark.kind === "silik" && !answers.includes(mark.choice))) missedFaint++;
    }
  });
  return { wrong, review, missedFaint, formsWithErrors: formsWithErrors.size };
}

function tune(questions: Measured[], score: (features: number[]) => number) {
  const scores = questions.map(({ features }) => features.map(score));
  const targetWrong = Math.floor(questions.length * 0.005);
  let best = { low: 0, high: 1, review: questions.length, wrong: 0 };
  for (let lower = 1; lower < 40; lower++) {
    for (let upper = lower; upper < 40; upper++) {
      const low = lower / 40;
      const high = upper / 40;
      const { wrong, review } = metrics(questions, (_, index) => decide(scores[index], low, high));
      if (wrong <= targetWrong && (review < best.review || review === best.review && wrong < best.wrong)) {
        best = { low, high, review, wrong };
      }
    }
  }
  return best;
}

async function main() {
  const training = await dataset(200, 1723);
  const validation = await dataset(80, 4211);
  const test = await dataset(120, 7309, true);
  console.table({ eğitim: { form: training.sheets, reddedilen: training.rejected, soru: training.questions.length },
    doğrulama: { form: validation.sheets, reddedilen: validation.rejected, soru: validation.questions.length },
    test: { form: test.sheets, reddedilen: test.rejected, soru: test.questions.length } });
  for (const split of [training, validation, test]) {
    if (!split.questions.length) throw new Error("En az bir veri ayrımındaki tüm formlar okunamadı.");
  }

  const contrast = (features: number[]) => features[0];
  const probability = train(training.questions);
  const thresholds = { "Yerel kontrast": tune(validation.questions, contrast), "Lojistik regresyon": tune(validation.questions, probability) };
  console.log("Doğrulama setinde seçilen eşikler ve sonuçlar");
  console.table(thresholds);
  console.log("Ayrı test seti. Sayılar soru bazında, son sütun form bazında.");
  console.table({
    "Mevcut okuyucu": metrics(test.questions, (question) => question.current),
    "Yerel kontrast": metrics(test.questions, ({ features }) => decide(features.map(contrast), thresholds["Yerel kontrast"].low, thresholds["Yerel kontrast"].high)),
    "Lojistik regresyon": metrics(test.questions, ({ features }) => decide(features.map(probability), thresholds["Lojistik regresyon"].low, thresholds["Lojistik regresyon"].high)),
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
