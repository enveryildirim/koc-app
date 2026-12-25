import { describe, expect, it } from "vitest";
import {
  computeScore,
  defaultExamTab,
  formatTopicSpec,
  gradeExam,
  keyFor,
  makeBooklet,
  maxScore,
  orderFor,
  parseLevelSpec,
  parseSections,
  parseTopicSpec,
  resolveScoring,
  topicStats,
  type ExamSection,
} from "./domain";

const sec = (name: string, keyA: string, extra: Partial<ExamSection> = {}): ExamSection => ({ name, count: keyA.length, keyA, keyB: "", ...extra });

describe("gradeExam: doğru / yanlış / boş ve net", () => {
  it.each([
    // [anahtar, cevap, yanlış başına, d, y, b, net]
    ["ABCD", "ABCD", 3, 4, 0, 0, 4],
    ["ABCD", "    ", 3, 0, 0, 4, 0],
    ["ABCD", "BBCD", 3, 3, 1, 0, 2.67], // 3 − 1/3
    ["ABCD", "BBCD", 4, 3, 1, 0, 2.75], // 3 − 1/4
    ["ABCD", "BACD", 0, 2, 2, 0, 2], // yanlış götürmez
    ["ABCD", "*BCD", 4, 3, 1, 0, 2.75], // çift işaret yanlış sayılır
    ["ABCD", "abcd", 3, 4, 0, 0, 4], // küçük harf
    ["ABCD", "AB", 3, 2, 0, 2, 2], // kısa cevap dizisi: eksikler boş
    ["AAAA", "BBBB", 3, 0, 4, 0, -1.33], // net eksiye düşebilir
  ])("anahtar %s, cevap %j, %i yanlış bir doğruyu götürür", (key, answers, wrongPer, d, y, b, net) => {
    const r = gradeExam([sec("Genel", key)], answers, "A", wrongPer);
    expect(r.stats[0]).toEqual({ d, y, b, net });
    expect(r.totalNet).toBe(net);
  });

  it("bölümler cevap dizisinde arka arkaya okunur", () => {
    const r = gradeExam([sec("Türkçe", "AB"), sec("Matematik", "CDA")], "AB" + "CDB", "A", 4);
    expect(r.stats.map((s) => [s.d, s.y, s.b])).toEqual([[2, 0, 0], [2, 1, 0]]);
    expect(r.totalNet).toBe(2 + 1.75);
  });

  it("B kitapçığı kendi anahtarıyla puanlanır; anahtarı girilmemişse A anahtarı kullanılır", () => {
    const s = sec("Genel", "ABCD", { keyB: "DCBA" });
    expect(gradeExam([s], "DCBA", "B", 4).stats[0].d).toBe(4);
    expect(gradeExam([s], "DCBA", "A", 4).stats[0].d).toBe(0);
    expect(gradeExam([sec("Genel", "ABCD")], "ABCD", "B", 4).stats[0].d).toBe(4);
  });

  it("puan ayarı verilirse puan da hesaplanır", () => {
    const r = gradeExam([sec("Genel", "AB")], "AB", "A", 4, { base: 100, coefs: [10] });
    expect(r.score).toBe(120);
  });
});

describe("kitapçık eşlemesi", () => {
  it("makeBooklet: B anahtarı, eşlemeye göre A anahtarının permütasyonudur", () => {
    const keyA = "ABCDEABCDEABCDE";
    const { key, order } = makeBooklet(keyA, 7);
    expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: keyA.length }, (_, i) => i));
    order.forEach((aIdx, j) => expect(key[j]).toBe(keyA[aIdx]));
    expect(makeBooklet(keyA, 7)).toEqual({ key, order }); // tohumla deterministik
  });

  it("orderFor: A birim sıradır; eksik ya da boyu tutmayan eşleme undefined", () => {
    const s = sec("Genel", "ABC", { bOrder: [2, 0, 1], cOrder: [0, 1] });
    expect(orderFor(s, "A")).toEqual([0, 1, 2]);
    expect(orderFor(s, "B")).toEqual([2, 0, 1]);
    expect(orderFor(s, "C")).toBeUndefined();
    expect(orderFor(s, "X")).toBeUndefined();
    expect(keyFor(s, "X")).toBe("ABC");
  });

  it("topicStats: B kitapçığındaki cevap, eşlemeyle A'daki konuya sayılır", () => {
    const s = sec("Fen", "AB", { keyB: "BA", bOrder: [1, 0], topics: ["Kuvvet", "Enerji"] });
    // B kitapçığında 1. soru = A'nın 2. sorusu (Enerji); öğrenci yalnız onu doğru yaptı
    const stats = topicStats([s], [{ answers: "BC", booklet: "B" }]);
    const by = Object.fromEntries(stats.map((t) => [t.topic, [t.correct, t.total]]));
    expect(by).toEqual({ Kuvvet: [0, 1], Enerji: [1, 1] });
  });

  it("topicStats: eşlemesi olmayan kitapçığın cevapları sayılmaz", () => {
    const s = sec("Fen", "AB", { keyB: "BA", topics: ["Kuvvet", "Enerji"] });
    expect(topicStats([s], [{ answers: "BA", booklet: "B" }]).every((t) => t.total === 0)).toBe(true);
  });

  it("topicStats: eş adlı farklı kazanımlar kimlik istendiğinde ayrı sayılır", () => {
    const s = sec("Matematik", "AB", { topics: ["Fonksiyonlar", "Fonksiyonlar"], outcomeIds: ["okul", "ayt"] });
    const results = [{ answers: "AC", booklet: "A" }];
    expect(topicStats([s], results)).toHaveLength(1);
    expect(topicStats([s], results, { byOutcome: true }).map(({ outcomeId, correct }) => [outcomeId, correct])).toEqual([
      ["okul", 1],
      ["ayt", 0],
    ]);
  });

  it("yazılışı değişen aynı kazanımı birleştirir, bağsız soruları kendi satırlarında tutar", () => {
    const s = sec("İlmihal", "ABCD", {
      topics: ["Teyemmüm", "Teyemmümün farzları", "Teyemmüm", ""],
      outcomeIds: ["teyemmum", "teyemmum", null, null],
      bOrder: [3, 2, 1, 0],
    });
    const stats = topicStats([s], [{ answers: "DCBA", booklet: "B" }], { byOutcome: true, includeUnassigned: true });
    expect(stats.map(({ topic, outcomeId, questions, correct }) => [topic, outcomeId, questions, correct])).toEqual([
      ["Teyemmüm", "teyemmum", 2, 2],
      ["Teyemmüm", undefined, 1, 1],
      ["", undefined, 1, 1],
    ]);
  });
});

describe("resolveScoring", () => {
  const lgs = [
    { name: "Türkçe", count: 20 }, { name: "Matematik", count: 20 }, { name: "Fen Bilimleri", count: 20 },
    { name: "T.C. İnkılap Tarihi", count: 10 }, { name: "Din Kültürü", count: 10 }, { name: "İngilizce", count: 10 },
  ];

  it("kayıtlı ayar (nesne ya da JSON) bölüm sayısı tutuyorsa kullanılır", () => {
    const stored = { base: 50, coefs: [1, 1, 1, 1, 1, 1] };
    expect(resolveScoring("LGS", lgs, stored)).toEqual(stored);
    expect(resolveScoring("LGS", lgs, JSON.stringify(stored))).toEqual(stored);
  });

  it("bozuk JSON ya da bölüm sayısı tutmayan ayar türün varsayılanına düşer", () => {
    const def = resolveScoring("LGS", lgs);
    expect(def.base).toBeCloseTo(194.752);
    expect(def.coefs).toHaveLength(6);
    expect(resolveScoring("LGS", lgs, "{bozuk")).toEqual(def);
    expect(resolveScoring("LGS", lgs, { base: 1, coefs: [1] })).toEqual(def);
  });

  it("bilinmeyen bölümde 100 üzerinden soru başına eşit ağırlık", () => {
    const s = resolveScoring("SERBEST", [{ name: "Genel", count: 20 }]);
    expect(s).toEqual({ base: 0, coefs: [5] });
    expect(maxScore([{ count: 20 }], s)).toBe(100);
  });

  it("computeScore eksi neti puana katmaz", () => {
    expect(computeScore([{ d: 0, y: 4, b: 0, net: -1 }, { d: 2, y: 0, b: 0, net: 2 }], { base: 10, coefs: [5, 5] })).toBe(20);
  });
});

describe("konu aralığı metni", () => {
  it("parseTopicSpec ve formatTopicSpec birbirinin tersidir", () => {
    const text = "1-3: Üslü ifadeler\n5: Karekök";
    const { topics, errors } = parseTopicSpec(text, 6);
    expect(errors).toEqual([]);
    expect(topics).toEqual(["Üslü ifadeler", "Üslü ifadeler", "Üslü ifadeler", "", "Karekök", ""]);
    expect(formatTopicSpec(topics)).toBe(text);
  });

  it("biçimsiz satır ve aralık dışı soru hata verir", () => {
    expect(parseTopicSpec("Konu", 5).errors).toHaveLength(1);
    expect(parseTopicSpec("4-9: Konu", 5).errors[0]).toMatch(/1–5/);
  });

  it("offset verildiğinde konu ve düzey aralıklarını kitapçık numaralarıyla okur ve yazar", () => {
    const text = "6-8: İbadet\n10: Ahlak";
    const parsed = parseTopicSpec(text, 5, 5);
    expect(parsed.errors).toEqual([]);
    expect(parsed.topics).toEqual(["İbadet", "İbadet", "İbadet", "", "Ahlak"]);
    expect(formatTopicSpec(parsed.topics, 5)).toBe(text);
    expect(parseTopicSpec("1-3: İbadet", 5, 5).errors[0]).toMatch(/6–10/);

    const levels = parseLevelSpec("6-7: Uygulama\n10: Analiz", 5, 5);
    expect(levels.errors).toEqual([]);
    expect(levels.levels).toEqual(["Uygulama", "Uygulama", "", "", "Analiz"]);
  });

  it("parseSections bozuk JSON'da boş liste döner", () => {
    expect(parseSections("{")).toEqual([]);
  });
});

describe("defaultExamTab: deneme varsayılan sekmesi", () => {
  const today = new Date(2026, 11, 17, 14, 0);
  it("çalışma kâğıdı veya eksik anahtarda Hazırlık açılır", () => {
    expect(defaultExamTab({ worksheet: true, keyed: true, resultCount: 5, examDate: today, now: today })).toBe("key");
    expect(defaultExamTab({ worksheet: false, keyed: false, resultCount: 0, examDate: today, now: today })).toBe("key");
  });
  it("sonuç varsa Sonuçlar açılır", () => {
    expect(defaultExamTab({ worksheet: false, keyed: true, resultCount: 1, examDate: today, now: today })).toBe("results");
  });
  it("sonuç yoksa ve sınav bugün ya da geçmişteyse Optik form tara açılır", () => {
    expect(defaultExamTab({ worksheet: false, keyed: true, resultCount: 0, examDate: today, now: today })).toBe("scan");
    expect(defaultExamTab({ worksheet: false, keyed: true, resultCount: 0, examDate: new Date(2026, 11, 10), now: today })).toBe("scan");
  });
  it("sonuç yoksa ve sınav ilerideyse Hazırlık açılır", () => {
    expect(defaultExamTab({ worksheet: false, keyed: true, resultCount: 0, examDate: new Date(2026, 11, 20), now: today })).toBe("key");
  });
});
