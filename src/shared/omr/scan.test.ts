import { describe, expect, it } from "vitest";
import { buildForm, computeLayout, PAGE_H, PAGE_W, VERSION_3_MARK, VERSION_SIZE, type FormSpec, type FormVersion, type Layout, type Prim } from "./layout";
import { FORM_CODE_QR, WRONG_FORM } from "./form-code";
import { MOTION_BLUR } from "./photo-quality";
import { readPhoto } from "./read-photo";
import { examQr, qrMatrix } from "./qr";
import { scanForm, VERSION_UNREADABLE, type ImageLike } from "./scan";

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

function render(prims: Prim[], marks: { x: number; y: number; r: number; shade?: number }[]): ImageLike {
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
  const ring = (cx: number, cy: number, r: number, sw: number, v: number) => {
    const Ro = (r + sw / 2) * SCALE;
    const Ri = Math.max(0, (r - sw / 2) * SCALE);
    for (let j = Math.floor(cy * SCALE - Ro); j <= Math.ceil(cy * SCALE + Ro); j++)
      for (let i = Math.floor(cx * SCALE - Ro); i <= Math.ceil(cx * SCALE + Ro); i++) {
        const d2 = (i - cx * SCALE) ** 2 + (j - cy * SCALE) ** 2;
        if (i >= 0 && j >= 0 && i < W && j < H && d2 <= Ro * Ro && d2 >= Ri * Ri) g[j * W + i] = v;
      }
  };
  for (const p of prims) {
    if (p.kind === "rect") {
      const v = gray(p.fill);
      if (v !== null) rect(p.x, p.y, p.w, p.h, v);
    } else if (p.kind === "circle") {
      const v = gray(p.fill);
      if (v !== null) disc(p.x, p.y, p.r, v);
      // Basılı baloncuk halkası (yeni motor satır hizalamasını bu halkaya göre yapar).
      const s = gray(p.stroke);
      if (s !== null && v === null) ring(p.x, p.y, p.r, p.sw ?? 0.3, s);
    }
  }
  for (const m of marks) disc(m.x, m.y, m.r, m.shade ?? 40); // kurşun kalem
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

/** Dikdörtgen bölgeyi (piksel) 3 dokunuşlu kutu süzgeciyle `passes` kez (dx, dy) yönünde bulanıklaştırır. */
function blur(img: ImageLike, [x0, y0, x1, y1]: number[], passes: number, dx: number, dy: number): ImageLike {
  const W = img.width;
  const d = new Uint8ClampedArray(img.data);
  for (let p = 0; p < passes; p++) {
    const src = new Uint8ClampedArray(d);
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const v = (src[((y - dy) * W + x - dx) * 4] + src[(y * W + x) * 4] + src[((y + dy) * W + x + dx) * 4]) / 3;
        const i = (y * W + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = v;
      }
  }
  return { ...img, data: d };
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
const layoutFor = (version: FormVersion) => computeLayout({ ...spec, version });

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

  it.each([1, 2, 3] as const)("sürüm %i formunda öğrenci numarasını, kitapçığı ve cevapları okur", (version) => {
    const layout = layoutFor(version);
    const image = render(buildForm(spec, layout), fill(layout, answers, "004217", "B"));
    const r = scanForm(image, layoutFor);
    expect(r.studentNo).toBe("004217");
    expect(r.studentSource).toBe("grid");
    expect(r.booklet).toBe("B");
    expect(r.version).toBe(version);
    expect(r.questions.map((q) => q.marked)).toEqual(answers);
    expect(r.rotation).toBe(0);
  });

  it("yeni baskıda 0–9 seçeneklerini her yazma kutusunun altında dikey sıralar", () => {
    expect(L.version).toBe(4);
    expect(L.student).toHaveLength(12);
    L.student.forEach((digits, index) => {
      const box = L.studentWrite[index];
      expect(digits.map((digit) => digit.label)).toEqual(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]);
      expect(digits.every((digit) => digit.x === box.x)).toBe(true);
      expect(digits[0].y).toBeGreaterThan(box.y);
      expect(digits.every((digit, i) => i === 0 || digit.y > digits[i - 1].y)).toBe(true);
      if (index > 0) expect(box.x).toBeGreaterThan(L.studentWrite[index - 1].x);
    });
  });

  it("ters çekilmiş fotoğrafı yön işaretinden düzeltip aynı sonucu verir", () => {
    const r = scanForm(rotate180(img), layoutFor);
    expect(r.oriented).toBe(true);
    expect(r.rotation).toBe(180);
    expect(r.questions.map((q) => q.marked)).toEqual(answers);
    expect(r.studentNo).toBe("004217");
  });

  it("kişisel formda numara kimlik şeridinden okunur", () => {
    const personal: FormSpec = { ...spec, personal: { studentNo: "000123456789", name: "Ali", className: "8-A" } };
    const PL = computeLayout(personal);
    const pimg = render(buildForm(personal, PL), fill(PL, answers, "", "A"));
    const r = scanForm(pimg, (v) => computeLayout({ ...personal, version: v }));
    expect(r.studentSource).toBe("id");
    expect(r.studentNo).toBe("000123456789");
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

describe("optik fotoğraf incelemesi", () => {
  const coded = { ...spec, examCode: "aaaaaaaaaaaaaaaa" };
  const L = computeLayout(coded);
  const print = (info: FormSpec) => buildForm(info, undefined, examQr(info));

  it("silik izi şık bazında incelemeye ayırır ve cevaba eklemez", () => {
    const image = render(print(coded), [
      { ...L.questions[0][2], r: L.r * 0.9, shade: 180 },
      { ...L.questions[1][0], r: L.r * 0.9 },
    ]);
    const result = readPhoto(image, coded);
    expect(result.questions[0]).toMatchObject({ marked: [], status: "uncertain", lightMarks: [2] });
    expect(result.questions[1]).toMatchObject({ marked: [0], status: "ok" });
    expect(result.questions[2]).toMatchObject({ marked: [], status: "blank" });
  });

  it.each([[2, "004217"], [3, "004217"], [4, "8000000001"], [4, "999999999999"]] as const)("sürüm %i sınav kodunu ve %s numarasını ters çekimde doğrular", (version, studentNo) => {
    const form = { ...coded, version };
    const image = rotate180(render(print(form), fill(computeLayout(form), answers, studentNo, "B")));
    expect(readPhoto(image, coded)).toMatchObject({ paperCode: "DT1:aaaaaaaaaaaaaaaa:g", studentNo, version });
    expect(() => readPhoto(image, { ...coded, examCode: "bbbbbbbbbbbbbbbb" })).toThrow(WRONG_FORM);
  });

  it("kodu kapatılmış yeni baskıyla eski kodsuz baskıyı ayırır", () => {
    const covered = print(coded).filter((p) => p.kind !== "rect" || p.x < FORM_CODE_QR.x || p.x >= FORM_CODE_QR.x + FORM_CODE_QR.size || p.y < FORM_CODE_QR.y || p.y >= FORM_CODE_QR.y + FORM_CODE_QR.size);
    expect(() => readPhoto(render(covered, []), coded)).toThrow("Sınav kodu okunamadı");
    for (const version of [1, 2] as const) {
      const old = { ...spec, version };
      const result = readPhoto(render(buildForm(old), []), coded);
      expect(result.version).toBe(version);
      expect(result.paperCode).toBeUndefined();
    }
  });

  it("çözülemeyecek kadar bulanık QR'ı beklenen sınavın deseniyle doğrular, başka sınavı reddeder", () => {
    const image = render(print(coded), fill(L, answers, "004217", "B"));
    const box = [FORM_CODE_QR.x - 3, FORM_CODE_QR.y - 3, FORM_CODE_QR.x + FORM_CODE_QR.size + 3, FORM_CODE_QR.y + FORM_CODE_QR.size + 3].map((v) => Math.round(v * SCALE));
    const blurred = blur(blur(image, box, 12, 1, 0), box, 12, 0, 1);
    expect(readPhoto(blurred, coded)).toMatchObject({ paperCode: "DT1:aaaaaaaaaaaaaaaa:g", studentNo: "004217", booklet: "B" });
    expect(() => readPhoto(blurred, { ...coded, examCode: "bbbbbbbbbbbbbbbb" })).toThrow("Sınav kodu okunamadı");
  });

  it("tek yönde sarsıntılı fotoğrafı okumadan yönlendirir", () => {
    const image = render(print(coded), fill(L, answers, "004217", "B"));
    const shaken = blur(image, [6, 0, image.width - 6, image.height], 2, 3, 0);
    expect(() => readPhoto(shaken, coded)).toThrow(MOTION_BLUR);
  });

  it("sürüm işaretlerinden birden fazlası koyuysa soru düzenini tahmin etmez", () => {
    const stain = { x: VERSION_3_MARK[0], y: VERSION_3_MARK[1], r: VERSION_SIZE / 2 };
    const image = render(print(coded), [...fill(L, answers, "004217", "B"), stain]);
    expect(() => readPhoto(image, coded)).toThrow(VERSION_UNREADABLE);
  });

  it("kişisel formu ve numara alanı kaldırılmış formu aynı sınavda ayırır", () => {
    const personal = { ...coded, personal: { studentNo: "4217", name: "Örnek", className: "8-A", qr: qrMatrix("https://example.com/kurum/ogrenciler/ornek") } };
    for (const version of [2, 3, 4] as const) {
      expect(readPhoto(render(print({ ...personal, version }), []), coded)).toMatchObject({ paperCode: "DT1:aaaaaaaaaaaaaaaa:p", studentNo: "4217", studentSource: "id", version });
    }
    expect(readPhoto(render(print({ ...coded, studentNumber: false }), []), coded)).toMatchObject({ paperCode: "DT1:aaaaaaaaaaaaaaaa:n", studentNo: "" });
  });
});
