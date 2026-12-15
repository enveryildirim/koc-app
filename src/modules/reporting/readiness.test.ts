import { describe, expect, it } from "vitest";
import { emptyCounts, filterReadinessStudents, normalizeReadiness, officialComparison, readinessStatus, READINESS_DEFAULTS } from "./readiness";

const t = { ready: 60, pass: 50 };

describe("hazırlık durumu", () => {
  it("60 ve üstü hazır, 50–59 sınırda, 50 altı hazır değil, puan yoksa deneme yok", () => {
    expect([100, 60, 59.9, 50, 49.9, 0].map((score) => readinessStatus(score, t))).toEqual(["ready", "ready", "borderline", "borderline", "notReady", "notReady"]);
    expect(readinessStatus(null, t)).toBe("untested");
    expect(readinessStatus(undefined, t)).toBe("untested");
  });

  it("bozuk ayar varsayılana döner", () => {
    expect(normalizeReadiness(null)).toEqual(READINESS_DEFAULTS);
    expect(normalizeReadiness({ ready: 50, pass: 60 })).toEqual(READINESS_DEFAULTS);
    expect(normalizeReadiness({ ready: "70", pass: 50 })).toEqual(READINESS_DEFAULTS);
    expect(normalizeReadiness({ ready: 70, pass: 45 })).toEqual({ ready: 70, pass: 45 });
  });

  it("öğrenci listesi derse, duruma ve aramaya göre süzülür; hazır olmayanı çok olan önce", () => {
    const student = (name: string, studentNo: string, courses: [string, "ready" | "borderline" | "notReady" | "untested"][]) => {
      const counts = emptyCounts();
      for (const [, status] of courses) counts[status]++;
      return { name, studentNo, courses: courses.map(([subjectId, status]) => ({ subjectId, status })), counts };
    };
    const list = [
      student("Can", "3", [["mat", "ready"], ["tar", "ready"]]),
      student("Ayşe", "1", [["mat", "notReady"], ["tar", "borderline"]]),
      student("Berk", "2", [["mat", "notReady"], ["tar", "notReady"]]),
      student("Deniz", "4", [["fiz", "untested"]]),
    ];
    expect(filterReadinessStudents(list, {}).map((s) => s.name)).toEqual(["Berk", "Ayşe", "Can", "Deniz"]);
    expect(filterReadinessStudents(list, { subjectId: "tar", status: "borderline" }).map((s) => s.name)).toEqual(["Ayşe"]);
    expect(filterReadinessStudents(list, { status: "untested" }).map((s) => s.name)).toEqual(["Deniz"]);
    expect(filterReadinessStudents(list, { subjectId: "fiz", q: "den" }).map((s) => s.name)).toEqual(["Deniz"]);
    expect(filterReadinessStudents(list, { q: "2" }).map((s) => s.name)).toEqual(["Berk"]);
  });

  it("deneme durumu ile resmî sonuç karşılaştırılır; ortalamalar sınava girenlerden", () => {
    const c = officialComparison([
      { courses: [
        { subjectId: "m", status: "ready", score: 80, official: 70 },
        { subjectId: "f", status: "notReady", score: 30, official: 40 },
      ] },
      { courses: [
        { subjectId: "m", status: "ready", score: 60, official: 45 },
        { subjectId: "f", status: "untested", score: null, official: 55 },
        { subjectId: "t", status: "borderline", score: 55, official: null },
        { subjectId: "k", status: "ready", score: 90 },
      ] },
    ]);
    expect(c.matrix.ready).toEqual({ passed: 1, failed: 1, absent: 0, missing: 1 });
    expect(c.matrix.notReady).toEqual({ passed: 0, failed: 1, absent: 0, missing: 0 });
    expect(c.totals).toEqual({ passed: 2, failed: 2, absent: 1, missing: 1 });
    expect(c.entered).toBe(5);
    expect(c.subjects.get("m")).toEqual({ counts: { passed: 1, failed: 1, absent: 0, missing: 0 }, official: 57.5, exam: 70 });
    expect(c.subjects.get("f")).toMatchObject({ official: 47.5, exam: 30 });
    expect(c.subjects.get("t")).toMatchObject({ official: null, exam: null });
  });
});
