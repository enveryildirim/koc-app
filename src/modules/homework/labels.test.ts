import { describe, expect, it } from "vitest";
import { currentRounds, isMemorizationDebt, itemLines, statusesFor } from "./labels";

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

describe("haftalara yayılan iş", () => {
  const hw = (id: string, seriesId: string | null, round: number, ...students: string[]) => ({ id, seriesId, round, statuses: students.map((studentId) => ({ studentId })) });

  it("listede güncel kontrol kalır; farklı tarihle devam edenler ayrı satır, tek seferlik ödev olduğu gibi durur", () => {
    const list = [hw("tek", null, 1, "a"), hw("k1", "k1", 1, "a", "b", "c"), hw("k2a", "k1", 2, "a"), hw("k2b", "k1", 2, "b"), hw("k3", "k1", 3, "a")];
    expect(currentRounds(list).map((h) => h.id)).toEqual(["tek", "k2b", "k3"]);
    // Sonraki kontrol silinince önceki yeniden görünür
    expect(currentRounds([hw("k1", "k1", 1, "a")]).map((h) => h.id)).toEqual(["k1"]);
  });

  it("maddeler satır satır okunur; boş satır ve madde imi atılır", () => {
    expect(itemLines("Araştırma\n\n - Taslak \n• Sunum\n-5 ile çarpma")).toEqual(["Araştırma", "Taslak", "Sunum", "-5 ile çarpma"]);
  });
});
