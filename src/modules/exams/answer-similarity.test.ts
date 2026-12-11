import { describe, expect, it } from "vitest";
import { analyzeAnswerSimilarity } from "./answer-similarity";
import { mappedKey, type ExamSection } from "./domain";

const section = (keyA: string, extra: Partial<ExamSection> = {}): ExamSection => ({
  name: "Matematik", count: keyA.length, keyA, keyB: "", ...extra,
});

const row = (id: string, answers: string, booklet = "A") => ({ id, answers, booklet });

describe("cevap benzerliği", () => {
  it("kitapçıkları soru bazında hizalar, geçersiz cevapları saymaz ve iki soru numarasını korur", () => {
    const keyA = "ABCDE? ";
    const bOrder = [2, 0, 1, 3, 4, 5, 6];
    const result = analyzeAnswerSimilarity({
      sections: [section(keyA, { bOrder, keyB: mappedKey(keyA, bOrder) }), { ...section("A", { bOrder: [0], keyB: "A" }), name: "Fen" }],
      booklets: ["A", "B"], choiceCount: 5,
      results: [row("a", "BBC* A B"), row("b", "CBB*ABDB", "B")],
    });
    expect(result).toMatchObject({ status: "ready", comparedPairs: 1, unmapped: [], pairs: [{
      answered: 4, bothWrong: 2, matchingWrong: 2, referenceQuestions: 0,
      matches: [{ section: "Matematik", firstQuestion: 1, secondQuestion: 2, option: "B", reference: null },
        { section: "Fen", firstQuestion: 1, secondQuestion: 1, option: "B", reference: null }],
    }] });
  });

  it.each([{ bOrder: undefined }, { bOrder: [0, 0] }, { bOrder: [0, 1] }])(
    "eksik veya tutarsız eşlemede yalnız aynı kitapçığı karşılaştırır ($bOrder)", ({ bOrder }) => {
      const result = analyzeAnswerSimilarity({
        sections: [section("AB", { keyB: "BA", bOrder })], booklets: ["A", "B"], choiceCount: 4,
        results: [row("a", "AA"), row("b", "AA", "B"), row("c", "AA", "B")],
      });
      expect(result).toMatchObject({ status: "ready", candidatePairs: 3, comparedPairs: 1,
        unmapped: [{ section: "Matematik", booklet: "B" }], pairs: [{ firstId: "b", secondId: "c", matchingWrong: 1 }],
      });
    },
  );

  it("eşlemesiz kitapçığın eksik anahtarının yerine A anahtarını kullanmaz", () => {
    expect(analyzeAnswerSimilarity({ sections: [section("A")], booklets: ["A", "B"], choiceCount: 4,
      results: [row("a", "B", "B"), row("b", "B", "B")],
    })).toMatchObject({ status: "ready", comparedPairs: 0, pairs: [] });
  });

  it("iki seçenekli havuz sorularını ve sorunun şık aralığı dışındaki işaretleri dışarıda bırakır", () => {
    expect(analyzeAnswerSimilarity({ sections: [section("AAA", { items: ["tf", "mc", "mc2"] })],
      booklets: ["A"], choiceCount: 5, questionOptions: new Map([["tf", 2], ["mc", 3], ["mc2", 5]]),
      results: [row("a", "BDB"), row("b", "BDB")],
    })).toMatchObject({ status: "ready", pairs: [{ answered: 1, matchingWrong: 1, matches: [{ firstQuestion: 3 }] }] });
  });

  it("çifti referanstan çıkarır ve sınıf seçildiğinde deneme genelindeki referansı korur", () => {
    const result = analyzeAnswerSimilarity({ sections: [section("A")], booklets: ["A"], choiceCount: 4,
      results: [row("a", "B"), row("b", "B"), ...[..."BBCCD"].map((answer, index) => row(`ref-${index}`, answer))],
      scope: new Set(["a", "b"]),
    });
    expect(result).toMatchObject({ status: "ready", candidatePairs: 1, comparedPairs: 1, pairs: [{
      referenceQuestions: 1, referenceMatches: 1, expected: 9 / 25, matches: [{ reference: {
        first: { count: 2, total: 5 }, second: { count: 2, total: 5 },
      } }],
    }] });
  });

  it("farklı başarı gruplarında her öğrenci için kendi grubunun dağılımını kullanır", () => {
    const result = analyzeAnswerSimilarity({ sections: [section("AAAA")], booklets: ["A"], choiceCount: 4,
      results: [row("a", "B   "), row("b", "BAAA"),
        ...[..."BBCCC"].map((answer, index) => row(`low-${index}`, `${answer}   `)),
        ...[..."BCCCC"].map((answer, index) => row(`high-${index}`, `${answer}AAA`))],
      scope: new Set(["a", "b"]),
    });
    expect(result).toMatchObject({ status: "ready", pairs: [{ expected: 14 / 25, matches: [{ reference: {
      first: { count: 2, total: 5 }, second: { count: 1, total: 5 },
    } }] }] });
  });

  it("sayfaları çiftleri tekrarlamadan döndürür ve referans yetersizliğini gösterir", () => {
    const input = { sections: [section("A")], booklets: ["A"] as const, choiceCount: 4,
      results: Array.from({ length: 7 }, (_, index) => row(String(index), "B")),
    };
    const first = analyzeAnswerSimilarity(input);
    const last = analyzeAnswerSimilarity({ ...input, page: 9 });
    if (first.status !== "ready" || last.status !== "ready") throw new Error("Analiz hazır olmalı");
    expect(first.pairs).toHaveLength(20);
    expect(last).toMatchObject({ page: 2, pages: 2, total: 21, pairs: [{ referenceQuestions: 1, expected: 1 }] });
    expect(first.pairs).not.toContainEqual(last.pairs[0]);
    expect(analyzeAnswerSimilarity({ ...input, results: input.results.slice(0, 6) })).toMatchObject({
      status: "ready", pairs: expect.arrayContaining([expect.objectContaining({ referenceQuestions: 0 })]),
    });
  });

  it("tek öğrencide ve çok büyük karşılaştırmalarda durumu bildirir", () => {
    const input = { sections: [section("A")], booklets: ["A"] as const, choiceCount: 4 };
    expect(analyzeAnswerSimilarity({ ...input, results: [row("a", "A")] })).toEqual({ status: "too-few" });
    expect(analyzeAnswerSimilarity({ ...input, results: Array.from({ length: 1000 }, (_, index) => row(String(index), "A")) }))
      .toEqual({ status: "too-large" });
  });

  it("büyük denemelerde seçilen öğrenciyi her adayla bir kez karşılaştırır", () => {
    const results = Array.from({ length: 1000 }, (_, index) => row(String(index), "B"));
    const result = analyzeAnswerSimilarity({ sections: [section("A")], booklets: ["A"], choiceCount: 4,
      results, studentResultId: "500",
    });
    expect(result).toMatchObject({ status: "ready", candidatePairs: 999, comparedPairs: 999, total: 999 });
    if (result.status !== "ready") throw new Error("Analiz hazır olmalı");
    expect(result.pairs.every((pair) => pair.firstId === "500" && pair.secondId !== "500")).toBe(true);
  });
});
