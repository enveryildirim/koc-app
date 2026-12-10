import { describe, expect, it } from "vitest";
import { curriculumMarkdown, parseCurriculumMarkdown, parseCurriculumTable, type CurriculumRow } from "../index";

describe("Markdown müfredat aktarımı", () => {
  it("sırayı, boş üniteyi ve Markdown kaçışlarını korur", () => {
    const rows: CurriculumRow[] = [
      { subject: "Bilim · Kültür", grade: "Seviye · A", unit: "Ünite 1", topic: "A \\| B * C", code: "K_1", outcome: "İlk satır\\\n<br> ve &#183; metin.", weeks: 3 },
      { subject: "Bilim · Kültür", grade: "Seviye · A", unit: "", topic: "Ünitesiz konu", code: "", outcome: "", weeks: 1 },
    ];

    const markdown = curriculumMarkdown(rows);
    expect(parseCurriculumMarkdown(markdown)).toEqual({ rows, errors: [], missing: [] });
  });

  it("önceden kopyalanan sınıf başlığını ve kod bloğuna alınmış tabloyu okur", () => {
    const text = [
      "```markdown",
      "# Matematik · 8. sınıf",
      "",
      "| Ünite | Konu | Kazanım kodu | Kazanım | Süre (hafta) |",
      "| --- | --- | --- | --- | ---: |",
      "| Sayılar | Çarpanlar ve Katlar | M.8.1.1 | Çarpanları bulur. | 2 |",
      "```",
    ].join("\r\n");

    expect(parseCurriculumMarkdown(text)).toEqual({
      rows: [{ subject: "Matematik", grade: "8", unit: "Sayılar", topic: "Çarpanlar ve Katlar", code: "M.8.1.1", outcome: "Çarpanları bulur.", weeks: 2 }],
      errors: [],
      missing: [],
    });
  });

  it("yanlış sütun sayısında kesilmiş müfredat üretmez", () => {
    const text = "# Fizik · 9. sınıf\n\n| Konu | Hafta |\n| --- | --- |\n| Kuvvet | 2 |\n| Hareket | 3 | Fazla alan |";
    expect(parseCurriculumMarkdown(text)).toEqual({ rows: [], errors: ["6. satır: 2 sütun olmalı."], missing: [] });
  });

  it("geçersiz süre için Markdown satır numarasını verir", () => {
    expect(parseCurriculumMarkdown("# Fizik · 9. sınıf\n\nKonu | Hafta\n--- | ---\nKuvvet | 25").errors)
      .toEqual(["5. satır: süre 1–20 hafta arası tam sayı olmalı."]);
  });

  it("Excel tablosunda üstteki üniteyi kullanmaya devam eder", () => {
    const { rows } = parseCurriculumTable([
      ["Ders", "Düzey", "Ünite", "Konu"],
      ["Fizik", "9", "Hareket", "Hız"],
      ["", "", "", "İvme"],
    ]);
    expect(rows.map(({ unit }) => unit)).toEqual(["Hareket", "Hareket"]);
  });
});
