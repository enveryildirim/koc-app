import { describe, expect, it } from "vitest";
import { addDays } from "@/shared/date";
import { DEFAULT_WEEKLY_TEMPLATE, isPeriodStart, lastPeriodStart, nextPeriodStart, periodEnd, periodLabel, periodStartOf, previousPeriodStart, weeklyMessage } from "./weekly";

describe("veli raporu sıklığı", () => {
  // 2026-12-14 Pazartesi
  it("haftalık: Pazartesi–Pazar", () => {
    expect(periodStartOf("2026-12-17", "WEEKLY")).toBe("2026-12-14");
    expect(periodEnd("2026-12-14", "WEEKLY")).toBe("2026-12-20");
    expect(lastPeriodStart("WEEKLY", "2026-12-17")).toBe("2026-12-07");
  });

  it("haftada iki: Pazartesi–Çarşamba ve Perşembe–Pazar", () => {
    expect(periodStartOf("2026-12-16", "HALF_WEEK")).toBe("2026-12-14");
    expect(periodStartOf("2026-12-17", "HALF_WEEK")).toBe("2026-12-17");
    expect(periodStartOf("2026-12-20", "HALF_WEEK")).toBe("2026-12-17");
    expect(periodEnd("2026-12-14", "HALF_WEEK")).toBe("2026-12-16");
    expect(periodEnd("2026-12-17", "HALF_WEEK")).toBe("2026-12-20");
    expect(nextPeriodStart("2026-12-14", "HALF_WEEK")).toBe("2026-12-17");
    expect(previousPeriodStart("2026-12-14", "HALF_WEEK")).toBe("2026-12-10");
    expect(lastPeriodStart("HALF_WEEK", "2026-12-18")).toBe("2026-12-14");
    expect([isPeriodStart("2026-12-17", "HALF_WEEK"), isPeriodStart("2026-12-17", "WEEKLY"), isPeriodStart("x", "WEEKLY")]).toEqual([true, false, false]);
    expect(periodLabel("2026-12-17", "HALF_WEEK")).toBe("17 Aralık – 20 Aralık");
  });

  it("iki haftada bir: sabit Pazartesi'den sayılan 14 günlük aralıklar", () => {
    const start = periodStartOf("2026-12-17", "BIWEEKLY");
    expect(periodStartOf(addDays(start, 13), "BIWEEKLY")).toBe(start);
    expect(nextPeriodStart(start, "BIWEEKLY")).toBe(addDays(start, 14));
    expect(previousPeriodStart(start, "BIWEEKLY")).toBe(addDays(start, -14));
    expect(isPeriodStart(addDays(start, 7), "BIWEEKLY")).toBe(false);
  });

  it("mesaj: aralığın tarihleri ve haftalık değilse \"bu aralıkta\"", () => {
    const text = weeklyMessage({
      digest: { exams: [], homework: { done: 0, partial: 0, notDone: 0 }, attendance: { total: 0, absent: 0, late: 0, excused: 0, absentSubjects: [] }, upcoming: [] },
      template: DEFAULT_WEEKLY_TEMPLATE, weekStart: "2026-12-14", period: "HALF_WEEK", studentName: "Ali", parentName: "", institution: "Kurum", note: "", url: null,
    });
    expect(text).toContain("Sayın Velimiz, Ali için 14 Aralık – 16 Aralık tarihlerinin özeti:");
    expect(text).toContain("• Bu aralıkta deneme, sözlü/yazılı, ödev ve yoklama kaydı yok.");
  });
});

