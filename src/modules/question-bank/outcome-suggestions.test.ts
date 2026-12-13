import { describe, expect, it } from "vitest";
import type { OutcomeRow } from "@/modules/curriculum";
import { cropOutcomeScope, suggestCropOutcomes } from "./outcome-suggestions";

function outcome(id: string, topic: string, description = "", tags: Partial<OutcomeRow> = {}): OutcomeRow {
  return { id, subject: "Matematik", grade: "8", unit: "", code: "", topic, outcome: description, ...tags };
}

describe("kesilen soru için kazanım önerileri", () => {
  it("ders eş adlarını ve düzey yazılışını tanır, başka ders veya düzeyden öneri vermez", () => {
    const rows = [outcome("current", "Veri Analizi"), outcome("tyt", "Veri Analizi", "", { grade: "TYT" }),
      outcome("science", "Veri Analizi", "", { subject: "Fen Bilimleri" })];
    expect(cropOutcomeScope(rows, "Temel Matematik", "8. sınıf").map((row) => row.id)).toEqual(["current"]);
    expect(cropOutcomeScope(rows, "Matematik", "")).toEqual([]);
  });

  it("aynı konudaki kazanımları soru kökündeki terimlere göre sıralar", () => {
    const rows = [
      outcome("graphs", "Veri Analizi", "Çizgi grafiğini yorumlar."),
      outcome("average", "Veri Analizi", "Aritmetik ortalamayı hesaplar."),
      outcome("powers", "Üslü İfadeler", "Tam sayıların kuvvetlerini hesaplar."),
    ];
    expect(suggestCropOutcomes({ stem: "6, 9 ve 15 değerlerinin aritmetik ortalaması kaçtır?" }, rows).map((row) => row.id)).toEqual(["average"]);
    expect(suggestCropOutcomes({ stem: "Veri analizinde çizgi grafiğine göre değişimi bulunuz." }, rows).map((row) => row.id)).toEqual(["graphs", "average"]);
  });

  it("yalnızca şıktaki ifadelerden, sayılardan ve genel soru kalıplarından kazanım çıkarmaz", () => {
    const rows = [outcome("powers", "Üslü İfadeler")];
    expect(suggestCropOutcomes({ stem: "Aşağıdaki ifadelerden hangisi doğrudur?", options: ["Üslü ifadeler", "Kareköklü ifadeler"] }, rows)).toEqual([]);
    expect(suggestCropOutcomes({ stem: "2 + 2" }, rows)).toEqual([]);
  });

  it("çekim ekini tanır, benzer yazılan farklı kavramı eklemez ve üç adayla sınırlanır", () => {
    const rows = [outcome("proportion", "Orantı"), ...[1, 2, 3, 4].map((i) => outcome(String(i), "Oran"))];
    expect(suggestCropOutcomes({ stem: "İki uzunluğun oranını bulunuz." }, rows).map((row) => row.id)).toEqual(["1", "2", "3"]);
  });
});
