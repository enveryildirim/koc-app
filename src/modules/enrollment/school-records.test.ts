import { describe, expect, it } from "vitest";
import {
  ABSENCE_LIMIT_DEFAULTS, absenceStatus, formatSchoolScore, normalizeAbsenceLimits, parseAbsenceDays, parseSchoolScore, schoolRisk, termScore, yearScore,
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
});
