import { describe, expect, it } from "vitest";
import {
  buildSubjectSections,
  examEligibilityIssues,
  groupPracticeItems,
  rankPracticeCandidates,
  type RankableCandidate,
} from "./practice";

const cand = (id: string, over: Partial<RankableCandidate> = {}): RankableCandidate => ({
  id,
  match: "topic",
  seen: false,
  uses: 0,
  grade: "Seviye-2",
  levelId: "lvl-2",
  difficulty: 2,
  ...over,
});

describe("rankPracticeCandidates", () => {
  it("katman önceliğini korur ve tekilleştirmede en güçlü katmanı tutar", () => {
    const out = rankPracticeCandidates(
      [
        cand("a", { match: "topic" }),
        cand("b", { match: "outcome" }),
        cand("a", { match: "same" }),
        cand("c", { match: "sibling" }),
      ],
      { levelId: "lvl-2", grade: "Seviye-2", difficulty: 2 },
    );
    expect(out.map((x) => [x.id, x.match])).toEqual([
      ["c", "sibling"],
      ["a", "same"],
      ["b", "outcome"],
    ]);
  });

  it("aynı katmanda görülmemiş → aynı düzey → az kullanılmış → yakın zorluk sırasını izler", () => {
    const out = rankPracticeCandidates(
      [
        cand("seen", { seen: true, uses: 0 }),
        cand("used", { uses: 2 }),
        cand("other-level", { levelId: "lvl-1", grade: "Seviye-1", uses: 0 }),
        cand("far-diff", { difficulty: 3 }),
        cand("best", { difficulty: 1 }),
      ],
      { levelId: "lvl-2", grade: "Seviye-2", difficulty: 1 },
    );
    expect(out.map((x) => x.id)).toEqual(["best", "far-diff", "used", "other-level", "seen"]);
  });

  it("limit parametresine uyar", () => {
    const out = rankPracticeCandidates(
      [cand("1"), cand("2"), cand("3")],
      { levelId: "lvl-2", grade: "Seviye-2", difficulty: 2 },
      2,
    );
    expect(out.map((x) => x.id)).toEqual(["1", "2"]);
  });
});

describe("groupPracticeItems", () => {
  it("aynı konudaki yanlışları tek kartta birleştirir ve adayları tekilleştirir", () => {
    const items = [
      {
        id: "w1", section: "İlmihal", no: 1, wrong: 2, topic: "Sualler tekrarı", curriculumTopicId: null,
        grade: "Seviye-2", levelId: "lvl-2", difficulty: 2,
        candidates: [cand("c1", { match: "topic" }), cand("c2", { match: "outcome" })],
      },
      {
        id: "w2", section: "İlmihal", no: 3, wrong: 1, topic: "sualler tekrarı", curriculumTopicId: null,
        grade: "Seviye-2", levelId: "lvl-2", difficulty: 2,
        candidates: [cand("c1", { match: "sibling" }), cand("c3", { match: "topic" })],
      },
      {
        id: "w3", section: "Tecvid", no: 2, wrong: 3, topic: "", curriculumTopicId: null,
        grade: "Seviye-2", levelId: "lvl-2", difficulty: 2,
        candidates: [],
      },
    ];
    const groups = groupPracticeItems(items);
    expect(groups).toHaveLength(2);
    expect(groups[0].section).toBe("Tecvid");
    expect(groups[0].wrongs.map((w) => w.id)).toEqual(["w3"]);
    expect(groups[1].section).toBe("İlmihal");
    expect(groups[1].maxWrong).toBe(2);
    expect(groups[1].totalWrong).toBe(3);
    expect(groups[1].wrongs.map((w) => w.id)).toEqual(["w1", "w2"]);
    expect(groups[1].candidates.map((c) => [c.id, c.match])).toEqual([
      ["c1", "sibling"],
      ["c2", "outcome"],
      ["c3", "topic"],
    ]);
  });

  it("konusuz soruları ayrı kartlarda bırakır", () => {
    const groups = groupPracticeItems([
      { id: "a", section: "İlmihal", no: 1, wrong: 1, topic: "", curriculumTopicId: null, grade: "", levelId: null, difficulty: 2, candidates: [] },
      { id: "b", section: "İlmihal", no: 2, wrong: 1, topic: "", curriculumTopicId: null, grade: "", levelId: null, difficulty: 2, candidates: [] },
    ]);
    expect(groups).toHaveLength(2);
  });
});

describe("buildSubjectSections", () => {
  it("tekilleştirip ilk görülme sırasıyla ders bölümlerine ayırır", () => {
    const subjects: Record<string, string> = { i1: "İlmihal", t1: "Tecvid", i2: "İlmihal", x1: "" };
    expect(buildSubjectSections(["i1", "t1", "i2", "i1", "x1"], (id) => subjects[id] ?? "")).toEqual([
      { name: "İlmihal", items: ["i1", "i2"] },
      { name: "Tecvid", items: ["t1"] },
      { name: "Genel", items: ["x1"] },
    ]);
  });
});

describe("examEligibilityIssues", () => {
  it("optik dışı, cevapsız ve şık sınırı aşan soruları raporlar", () => {
    const info: Record<string, { label: string; type: string; answer: string; optionCount: number }> = {
      ok: { label: "İlmihal 1", type: "MC", answer: "B", optionCount: 4 },
      open: { label: "İlmihal 2", type: "OPEN", answer: "örnek", optionCount: 0 },
      noans: { label: "Tecvid 1", type: "MC", answer: "", optionCount: 4 },
      wide: { label: "Tecvid 2", type: "MC", answer: "E", optionCount: 5 },
    };
    expect(examEligibilityIssues(["ok", "open", "noans", "wide", "ok"], (id) => info[id], "LGS")).toEqual([
      { id: "open", label: "İlmihal 2", reason: "açık uçlu optikle okunamaz" },
      { id: "noans", label: "Tecvid 1", reason: "doğru cevap girilmemiş" },
      { id: "wide", label: "Tecvid 2", reason: "5 şık var, bu türde en fazla 4" },
    ]);
  });
});
