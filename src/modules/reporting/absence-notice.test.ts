import { describe, expect, it } from "vitest";
import { absenceNoticeMessage } from "./absence-notice";

describe("veliye aynı gün devamsızlık bildirimi", () => {
  const base = { parentName: "Ayşe Yılmaz", studentName: "Ali Yılmaz", date: "2026-12-15", today: "2026-12-15", institution: "Örnek Ortaokul" };

  it("tek ders, bugün", () => {
    expect(absenceNoticeMessage({ ...base, lessons: [{ startTime: "09:00", subject: "Matematik" }] })).toBe(
      "Sayın Ayşe Yılmaz, Ali Yılmaz bugün (15 Aralık Salı) 09:00 Matematik dersine gelmedi. Bilginize sunarız.\n\nÖrnek Ortaokul",
    );
  });

  it("birden çok ders saat sırasıyla; geçmiş gün; veli adı yoksa genel hitap", () => {
    const text = absenceNoticeMessage({
      ...base,
      parentName: "",
      today: "2026-12-16",
      lessons: [{ startTime: "10:40", subject: "Türkçe" }, { startTime: "09:00", subject: "Matematik" }],
    });
    expect(text).toContain("Sayın Velimiz, Ali Yılmaz 15 Aralık Salı günü şu derslere gelmedi: 09:00 Matematik, 10:40 Türkçe.");
  });
});
