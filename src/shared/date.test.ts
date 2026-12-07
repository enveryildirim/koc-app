import { describe, expect, it } from "vitest";
import { addDays, addMonths, dayOfWeek, endOfDay, fmtDay, monthGrid, startOfDay, ymd } from "./date";

describe("tarih yardımcıları", () => {
  it.each([
    ["2026-12-31", 1, "2027-01-01"],
    ["2026-03-01", -1, "2026-02-28"],
    ["2028-03-01", -1, "2028-02-29"], // artık yıl
    ["2026-03-28", 2, "2026-03-30"], // Avrupa'da yaz saatine geçiş haftası
    ["2026-10-24", 2, "2026-10-26"],
    ["2026-12-06", -14, "2026-11-22"],
  ])("addDays(%s, %i) = %s", (d, n, out) => {
    expect(addDays(d, n)).toBe(out);
  });

  it.each([
    ["2026-12-07", 1], // Pazartesi
    ["2026-12-06", 7], // Pazar
    ["2026-12-12", 6],
  ])("dayOfWeek(%s) = %i (1 = Pazartesi)", (d, n) => {
    expect(dayOfWeek(d)).toBe(n);
  });

  it("ymd İstanbul gününü verir (sürecin saat diliminden bağımsız; gece 00:00–03:00 arası dün olmaz)", () => {
    expect(ymd(new Date("2026-12-06T20:59:00Z"))).toBe("2026-12-06"); // İstanbul 23:59
    expect(ymd(new Date("2026-12-06T21:01:00Z"))).toBe("2026-12-07"); // İstanbul 00:01, UTC hâlâ 6 Aralık
    expect(ymd("2026-12-01")).toBe("2026-12-01"); // UTC gece yarısı olarak saklanan tarih
  });

  it("startOfDay / endOfDay İstanbul gününün sınırları", () => {
    expect(startOfDay("2026-12-07").toISOString()).toBe("2026-12-06T21:00:00.000Z");
    expect(endOfDay("2026-12-07").toISOString()).toBe("2026-12-07T20:59:59.999Z");
  });

  it("fmtDay Türkçe gösterir", () => {
    expect(fmtDay("2026-12-01", { day: "numeric", month: "long" })).toBe("1 Aralık");
    expect(fmtDay("2026-12-07", { weekday: "long" })).toBe("Pazartesi");
  });

  it("addMonths yıl sınırını geçer", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
  });

  it("monthGrid Pazartesi başlar, ayın bütün günlerini tam haftalarla kapsar", () => {
    const g = monthGrid("2026-12");
    expect(g.every((w) => w.length === 7 && dayOfWeek(w[0]) === 1)).toBe(true);
    const days = g.flat();
    expect(days).toContain("2026-12-01");
    expect(days).toContain("2026-12-31");
    expect(days[0]).toBe("2026-11-30");
  });
});
