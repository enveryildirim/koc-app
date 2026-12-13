import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import type { ImageLike } from "@/shared/omr/page-geometry";
import { digitRecognizer } from "./scan-digits";
import { readAttendance, readBoxScore, readLegacyScore } from "./scan-score";

type Stroke = readonly [x: number, y: number, w: number, h: number, shade?: number];

function cell(width: number, ...strokes: Stroke[]): ImageLike {
  const height = 36;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [x, y, w, h, shade = 30] of strokes) {
    for (let row = y; row < y + h; row++) for (let col = x; col < x + w; col++) {
      data.set([shade, shade, shade, 255], (row * width + col) * 4);
    }
  }
  return { data, width, height };
}

describe("cetvelden puan okuma", () => {
  it("basılı ayırıcıyı boş bırakır ve okunan sıfırı puan olarak korur", () => {
    const recognize = vi.fn(() => ({ digit: 0, confidence: 0.98 }));
    expect(readBoxScore(cell(64, [32, 0, 1, 7, 170], [32, 15, 1, 7, 170]), 2, 4, 80, recognize)).toEqual({ value: "" });
    expect(recognize).not.toHaveBeenCalled();
    expect(readBoxScore(cell(64, [42, 7, 8, 20]), 2, 4, 80, recognize)).toEqual({ value: "0" });
  });

  it("silik izi boş saymaz ve belirgin bir rakamın yanındaki silik haneyi düşürmez", () => {
    const recognize = () => ({ digit: 7, confidence: 1 });
    expect(readBoxScore(cell(64, [12, 7, 5, 20, 218]), 2, 4, 80, recognize)).toEqual({ value: "", issue: "faint" });
    expect(readBoxScore(cell(64, [12, 7, 5, 20], [43, 8, 5, 17, 218]), 2, 4, 80, recognize)).toEqual({ value: "", issue: "faint" });
    expect(readLegacyScore(cell(64, [12, 7, 5, 20, 218]), 80, recognize)).toEqual({ value: "", issue: "faint" });
  });

  it("ayırıcıyı aşan yazıyı ve iki rakam arasındaki boş haneyi incelemeye ayırır", () => {
    const recognize = vi.fn(() => ({ digit: 1, confidence: 1 }));
    expect(readBoxScore(cell(64, [27, 10, 11, 3]), 2, 4, 80, recognize)).toEqual({ value: "", issue: "position" });
    const diagonal: Stroke[] = Array.from({ length: 11 }, (_, i) => [27 + i, 8 + i, 1, 1]);
    expect(readBoxScore(cell(64, ...diagonal), 2, 4, 80, recognize)).toEqual({ value: "", issue: "position" });
    expect(recognize).not.toHaveBeenCalled();
    expect(readBoxScore(cell(96, [11, 7, 5, 20], [76, 8, 5, 17]), 3, 4, 100, recognize)).toEqual({ value: "", issue: "position" });
  });

  it("iki haneyi birleştirir ve düşük güvenle üst sınır aşımını farklı gösterir", () => {
    const image = cell(64, [11, 7, 5, 20], [43, 8, 7, 17]);
    const recognize = vi.fn().mockReturnValueOnce({ digit: 1, confidence: 0.98 }).mockReturnValue({ digit: 0, confidence: 0.99 });
    expect(readBoxScore(image, 2, 4, 80, recognize)).toEqual({ value: "10" });
    expect(readBoxScore(image, 2, 4, 80, () => ({ digit: 2, confidence: 0.82 }))).toEqual({ value: "22", issue: "confidence" });
    expect(readBoxScore(image, 2, 4, 80, () => ({ digit: 9, confidence: 0.99 }))).toEqual({ value: "99", issue: "range" });
  });

  it("Gelmedi işaretiyle sıfır ya da silik puan çakıştığında inceleme ister", () => {
    expect(readAttendance(0.5, [{ value: "" }])).toEqual({ absent: true, attendanceReview: false });
    expect(readAttendance(0.5, [{ value: "0" }])).toEqual({ absent: false, attendanceReview: true });
    expect(readAttendance(0.5, [{ value: "", issue: "faint" }])).toEqual({ absent: false, attendanceReview: true });
  });

  it("uygulamadaki rakam modeliyle aynı kutuda boşu, sıfırı ve onu ayırır", () => {
    const weights = readFileSync(new URL("../../../public/models/assessment-mnist.f32", import.meta.url));
    const recognize = digitRecognizer(Float32Array.from({ length: weights.length / 4 }, (_, i) => weights.readFloatLE(i * 4)));
    const image = cell(72);
    expect(readBoxScore(image, 2, 4, 80, recognize)).toEqual({ value: "" });
    for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
      const radius = Math.hypot((x - 54) / 8, (y - 18) / 11);
      if (radius >= 0.76 && radius <= 1.06) image.data.set([35, 35, 35, 255], (y * image.width + x) * 4);
    }
    expect(readBoxScore(image, 2, 4, 80, recognize)).toEqual({ value: "0" });
    for (let y = 7; y < 28; y++) for (let x = 16; x < 20; x++) image.data.set([35, 35, 35, 255], (y * image.width + x) * 4);
    expect(readBoxScore(image, 2, 4, 80, recognize)).toEqual({ value: "10" });
  });
});
