import { describe, expect, it } from "vitest";
import { emptyCounts, filterReadinessStudents, normalizeReadiness, readinessStatus, READINESS_DEFAULTS } from "./readiness";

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
});
