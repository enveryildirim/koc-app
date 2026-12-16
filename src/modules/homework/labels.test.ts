import { describe, expect, it } from "vitest";
import { isMemorizationDebt, statusesFor } from "./labels";

describe("ezber etiketleri", () => {
  it("ezberde durumlar verdi / eksik / veremedi diye okunur, ödevde değişmez", () => {
    expect(statusesFor("MEMORIZATION").DONE.label).toBe("Verdi");
    expect(statusesFor("MEMORIZATION").NOT_DONE.label).toBe("Veremedi");
    expect([statusesFor("PERFORMANCE_TASK").DONE.label, statusesFor("PERFORMANCE_TASK").NOT_DONE.label]).toEqual(["Teslim etti", "Teslim etmedi"]);
    expect(statusesFor("HOMEWORK").DONE.label).toBe("Yaptı");
    expect(statusesFor(undefined).PENDING.label).toBe("Bekliyor");
  });

  it("geciken: teslim günü bugünden önce ve verilmemiş; teslim günü ve verilen parça gecikmiş değildir", () => {
    expect(isMemorizationDebt("NOT_DONE", "2026-12-14", "2026-12-15")).toBe(true);
    expect(isMemorizationDebt("PARTIAL", "2026-12-14", "2026-12-15")).toBe(true);
    expect(isMemorizationDebt("NOT_DONE", "2026-12-15", "2026-12-15")).toBe(false);
    expect(isMemorizationDebt("DONE", "2026-12-01", "2026-12-15")).toBe(false);
    expect(isMemorizationDebt("PENDING", "2026-12-01", "2026-12-15")).toBe(false);
  });
});
