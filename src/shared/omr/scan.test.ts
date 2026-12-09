import { describe, expect, it } from "vitest";
import { buildForm, computeLayout, PAGE_H, PAGE_W, type FormSpec, type Layout, type Prim } from "./layout";
import { encodeStudentId } from "./idcode";
import { scanForm, type ImageLike } from "./scan";

/*
 * Optik taramanın uçtan uca testi, tarayıcı (canvas) olmadan: form çizim primitifleri test içinde gri piksellere çizilir,
 * işaretlenen baloncuklar kurşun kalem gibi doldurulur, sonra scanForm okur. Yazılar çizilmez (tarayıcı yazıya bakmaz).
 */
const SCALE = 6; // ~150 dpi

function gray(hex?: string) {
  if (!hex || hex === "none") return null;
  const h = hex.replace("#", "");
  const f = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16));
  return Math.round(0.299 * r + 0.587 * g + 0.114 * b);
}

function render(prims: Prim[], marks: { x: number; y: number; r: number }[]): ImageLike {
  const W = PAGE_W * SCALE;
  const H = PAGE_H * SCALE;
  const g = new Uint8ClampedArray(W * H).fill(255);
  const rect = (x: number, y: number, w: number, h: number, v: number) => {
    for (let j = Math.max(0, Math.round(y * SCALE)); j < Math.min(H, Math.round((y + h) * SCALE)); j++)
      for (let i = Math.max(0, Math.round(x * SCALE)); i < Math.min(W, Math.round((x + w) * SCALE)); i++) g[j * W + i] = v;
  };
  const disc = (cx: number, cy: number, r: number, v: number) => {
    const R = r * SCALE;
    for (let j = Math.floor(cy * SCALE - R); j <= Math.ceil(cy * SCALE + R); j++)
      for (let i = Math.floor(cx * SCALE - R); i <= Math.ceil(cx * SCALE + R); i++)
        if (i >= 0 && j >= 0 && i < W && j < H && (i - cx * SCALE) ** 2 + (j - cy * SCALE) ** 2 <= R * R) g[j * W + i] = v;
  };
  for (const p of prims) {
    if (p.kind === "rect") {
      const v = gray(p.fill);
      if (v !== null) rect(p.x, p.y, p.w, p.h, v);
    } else if (p.kind === "circle") {
      const v = gray(p.fill);
      if (v !== null) disc(p.x, p.y, p.r, v);
    }
  }
  for (const m of marks) disc(m.x, m.y, m.r, 40); // kurşun kalem
  const data = new Uint8ClampedArray(W * H * 4);
  for (let k = 0; k < W * H; k++) data.set([g[k], g[k], g[k], 255], k * 4);
  return { data, width: W, height: H };
}

/** Görüntüyü 180° döndürür (ters çekilmiş fotoğraf). */
function rotate180(img: ImageLike): ImageLike {
  const n = img.width * img.height;
  const data = new Uint8ClampedArray(img.data.length);
  for (let k = 0; k < n; k++) data.set(img.data.subarray(k * 4, k * 4 + 4), (n - 1 - k) * 4);
  return { ...img, data };
}

const spec: FormSpec = {
  title: "Deneme",
  brand: "Test",
  booklets: ["A", "B"],
  sections: [{ name: "Türkçe", count: 6 }, { name: "Matematik", count: 6 }],
  questions: Array.from({ length: 12 }, () => ({ choiceCount: 4 })),
};

/** Cevaplar: soru başına işaretlenen şık indeksleri. */
function fill(L: Layout, answers: number[][], studentNo: string, booklet: string) {
  const marks: { x: number; y: number; r: number }[] = [];
  const r = L.r * 0.9;
  answers.forEach((a, q) => a.forEach((c) => marks.push({ ...L.questions[q][c], r })));
  [...studentNo].forEach((d, col) => marks.push({ ...L.student[col][Number(d)], r }));
  const b = L.booklet.find((x) => x.label === booklet);
  if (b) marks.push({ ...b, r });
  return marks;
}

const answers = [[0], [1], [2], [3], [], [0, 2], [3], [2], [1], [0], [], [1]];
const layoutFor = (v: 1 | 2) => computeLayout({ ...spec, version: v });

describe("optik form tarama (sentetik görüntü)", () => {
  const L = computeLayout(spec);
  const img = render(buildForm(spec, L), fill(L, answers, "004217", "B"));

  it("cevapları, boş ve çift işaretli soruları okur", () => {
    const r = scanForm(img, layoutFor);
    expect(r.questions.map((q) => q.marked)).toEqual(answers);
    expect(r.questions[4].status).toBe("blank");
    expect(r.questions[5].status).toBe("multiple");
    expect(r.questions[0].status).toBe("ok");
  });

  it("öğrenci numarasını, kitapçığı ve sürümü okur", () => {
    const r = scanForm(img, layoutFor);
    expect(r.studentNo).toBe("004217");
    expect(r.studentSource).toBe("grid");
    expect(r.booklet).toBe("B");
    expect(r.version).toBe(2);
    expect(r.rotation).toBe(0);
  });

  it("ters çekilmiş fotoğrafı yön işaretinden düzeltip aynı sonucu verir", () => {
    const r = scanForm(rotate180(img), layoutFor);
    expect(r.oriented).toBe(true);
    expect(r.rotation).toBe(180);
    expect(r.questions.map((q) => q.marked)).toEqual(answers);
    expect(r.studentNo).toBe("004217");
  });

  it("kişisel formda numara kimlik şeridinden okunur", () => {
    const personal: FormSpec = { ...spec, personal: { studentNo: "4217", name: "Ali", className: "8-A" } };
    const PL = computeLayout(personal);
    const bits = encodeStudentId("4217");
    const strip = PL.idStrip.filter((_, i) => bits[i]).map((c) => ({ ...c, r: 1.5 }));
    // Şerit hücreleri kare basılır; testte dolu daire yeterli (hücre merkezinin %30'u ölçülür)
    const pimg = render(buildForm(personal, PL), [...fill(PL, answers, "", "A"), ...strip]);
    const r = scanForm(pimg, (v) => computeLayout({ ...personal, version: v }));
    expect(r.studentSource).toBe("id");
    expect(r.studentNo).toBe("4217");
    expect(r.booklet).toBe("A");
  });

  it("kısmi kalem izi: yarı dolu işaret sayılır, az dolu belirsiz, nokta boş", () => {
    // Ölçüm baloncuğun iç %62'lik dairesinde yapılır; işaret yarıçapı oranının karesi kadar dolu görünür
    const q = (i: number, k: number) => ({ ...L.questions[i][0], r: L.r * k });
    const partial = render(buildForm(spec, L), [q(0, 0.5), q(1, 0.36), q(2, 0.2)]);
    const r = scanForm(partial, layoutFor);
    expect(r.questions[0].marked).toEqual([0]);
    expect(r.questions[1].status).toBe("uncertain");
    expect(r.questions[2].status).toBe("blank");
  });

  it("dolu cevabın yanında ikinci bir iz varsa öğretmene kontrol bırakır", () => {
    const image = render(buildForm(spec, L), [
      { ...L.questions[0][0], r: L.r * 0.9 }, { ...L.questions[0][1], r: L.r * 0.36 },
    ]);
    const result = scanForm(image, layoutFor);
    expect(result.questions[0].marked).toEqual([0]);
    expect(result.questions[0].status).toBe("uncertain");
  });

  it("aralıklı numarayı ve ikinci iz taşıyan kitapçığı doğrulanmış kabul etmez", () => {
    const image = render(buildForm(spec, L), [
      { ...L.student[0][2], r: L.r * 0.9 }, { ...L.student[2][3], r: L.r * 0.9 },
      { ...L.booklet[0], r: L.r * 0.9 }, { ...L.booklet[1], r: L.r * 0.36 },
    ]);
    const result = scanForm(image, layoutFor);
    expect(result.studentNo).toBe("23");
    expect(result.studentIssue).toBe("grid");
    expect(result.booklet).toBe("");
  });
});
