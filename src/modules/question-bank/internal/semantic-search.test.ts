import { describe, expect, it } from "vitest";
import { packQuestionVector, questionVectorScore, semanticDocument } from "./semantic-documents";
import { SEMANTIC_DIMENSIONS } from "./semantic-model";
import { meaningRanker } from "./semantic-ranking";

describe("soru havuzu anlam araması", () => {
  it("görsel sorunun onaylı kökünü kullanır ve içerik değişikliğinde eski vektörü ayırt eder", () => {
    const question = { subject: "Matematik", topic: "Veri Analizi", text: "", content: "", transcript: "" };
    expect(semanticDocument(question)).toBeNull();
    const transcript = JSON.stringify({ stem: "**Grafiği** inceleyiniz.", options: ["Çeldirici metni"] });
    const before = semanticDocument({ ...question, transcript });
    expect(before?.text).toBe("Grafiği inceleyiniz. · Matematik · Veri Analizi");
    expect(semanticDocument({ ...question, transcript, topic: "Grafikler" })?.hash).not.toBe(before?.hash);
  });

  it("vektörü hassasiyetiyle saklar ve yanlış boyuttaki kaydı atlar", () => {
    const vector = new Float32Array(SEMANTIC_DIMENSIONS);
    vector[0] = 0.6;
    vector[1] = 0.8;
    const packed = packQuestionVector(vector);
    expect(questionVectorScore(vector, packed)).toBeCloseTo(1);
    expect(questionVectorScore(vector, packed.subarray(4))).toBe(-1);
  });

  it("yakın model puanlarında çizelgeden ortalama bulmayı olasılığın önüne alır", () => {
    const score = meaningRanker("tablodan ortalama bulma");
    expect(score(0.80, "Çizelgeye göre gün başına düşen satış sayısını bulunuz.")).toBeGreaterThan(
      score(0.83, "Torbadaki mavi topu çekme olasılığı nedir?"),
    );
  });
});
