import { describe, expect, it } from "vitest";
import {
  ABSENCE_LIMIT_DEFAULTS, absenceStatus, formatSchoolScore, gradeDrops, normalizeAbsenceLimits, parseAbsenceDays, parseSchoolScore, schoolRisk, termScore, yearScore,
} from "./school-records";

describe("okul kayıtları", () => {
  it("dönem puanı girilen notların ortalaması, yıl sonu dönem puanlarının ortalaması", () => {
    expect(termScore({ exam1: 40, exam2: 60, perf1: 90, perf2: 100 })).toBe(72.5);
    expect(termScore({ exam1: 45, exam2: null, perf1: 50 })).toBe(47.5);
    expect(termScore({})).toBeNull();
    expect(termScore(undefined)).toBeNull();
    expect(yearScore([47.5, 55])).toBe(51.25);
    expect(yearScore([null, 70])).toBe(70);
    expect(yearScore([null, null])).toBeNull();
    expect([null, 51.25, 80].map(formatSchoolScore)).toEqual(["—", "51,25", "80"]);
  });

  it("Excel hücresi: not 0–100, gün tam ya da yarım", () => {
    expect([85, "85", "67,5", " 0 ", "100"].map(parseSchoolScore)).toEqual([85, 85, 67.5, 0, 100]);
    expect(["", null, undefined].map(parseSchoolScore)).toEqual([undefined, undefined, undefined]);
    expect(["101", "-1", "G"].map(parseSchoolScore).every(Number.isNaN)).toBe(true);
    expect([3, "2,5", "0"].map(parseAbsenceDays)).toEqual([3, 2.5, 0]);
    expect(["1,3", "400", "x"].map(parseAbsenceDays).every(Number.isNaN)).toBe(true);
  });

  it("devamsızlık: sınıra eşit aşma değil, üstü aşma; 2 gün kala yaklaşıyor", () => {
    const L = ABSENCE_LIMIT_DEFAULTS;
    expect(absenceStatus({ excused: 0, unexcused: 7 }, L)).toBe("ok");
    expect(absenceStatus({ excused: 0, unexcused: 8 }, L)).toBe("near");
    expect(absenceStatus({ excused: 0, unexcused: 10 }, L)).toBe("near");
    expect(absenceStatus({ excused: 0, unexcused: 10.5 }, L)).toBe("over");
    expect(absenceStatus({ excused: 25, unexcused: 3 }, L)).toBe("near");
    expect(absenceStatus({ excused: 27, unexcused: 3.5 }, L)).toBe("over");
    expect(absenceStatus({ excused: 0, unexcused: 0 }, L)).toBe("ok");
    expect(normalizeAbsenceLimits({ unexcused: 12, total: "x" })).toEqual({ unexcused: 12, total: 30, warnWithin: 2 });
  });

  it("risk: 1–3 zayıf sorumluluk, 4 ve üstü sınıf tekrarı", () => {
    expect([0, 1, 3, 4, 7].map(schoolRisk)).toEqual(["none", "responsible", "responsible", "repeat", "repeat"]);
  });

  it("notu düşen: son dönemde 15 puan ve üstü düşüş; önceki döneme göre dönem puanı", () => {
    const t1 = { name: "1. dönem", grades: { exam1: 80, exam2: 85, perf1: 90, perf2: 90 } };
    expect(gradeDrops([{ name: "1. dönem", grades: { exam1: 80, exam2: 66 } }])).toEqual([]);
    expect(gradeDrops([{ name: "1. dönem", grades: { exam1: 80, exam2: 65, perf1: 100, perf2: 70 } }])).toEqual([
      { from: "1. yazılı", to: "2. yazılı", before: 80, after: 65 },
      { from: "1. performans", to: "2. performans", before: 100, after: 70 },
    ]);
    // 2. dönemde yalnız 1. yazılı girildi: dönem puanı 86,25 → 60
    expect(gradeDrops([t1, { name: "2. dönem", grades: { exam1: 60 } }])).toEqual([{ from: "1. dönem puanı", to: "2. dönem puanı", before: 86.25, after: 60 }]);
    // Son dönemde not yoksa önceki döneme bakılır
    expect(gradeDrops([{ name: "1. dönem", grades: { exam1: 90, exam2: 70 } }, { name: "2. dönem", grades: null }])).toHaveLength(1);
    expect(gradeDrops([])).toEqual([]);
  });
});
