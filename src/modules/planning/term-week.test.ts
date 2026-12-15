import { describe, expect, it } from "vitest";
import { termWeek } from "./calendar";

describe("dönemin ders haftası", () => {
  // 2026-09-07 Pazartesi; 3. hafta (09-21…09-25) izin
  const term = { startsOn: "2026-09-07", endsOn: "2026-10-16" };
  const holidays = [{ startDate: "2026-09-19", endDate: "2026-09-27" }];

  it("izin haftası sayılmaz, gün izin haftasındaysa hafta yok", () => {
    expect(termWeek(term, "2026-09-07", holidays)).toEqual({ week: 1, weeks: 5 });
    expect(termWeek(term, "2026-09-16", holidays)).toEqual({ week: 2, weeks: 5 });
    expect(termWeek(term, "2026-09-23", holidays)).toEqual({ week: null, weeks: 5 });
    expect(termWeek(term, "2026-09-30", holidays)).toEqual({ week: 3, weeks: 5 });
    expect(termWeek(term, "2026-10-16", holidays)).toEqual({ week: 5, weeks: 5 });
  });

  it("dönem hafta ortasında başlarsa o hafta da sayılır; tatil yoksa takvim haftası", () => {
    expect(termWeek({ startsOn: "2026-09-10", endsOn: "2026-09-30" }, "2026-09-11", [])).toEqual({ week: 1, weeks: 4 });
  });
});
