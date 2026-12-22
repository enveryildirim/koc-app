import { describe, expect, it } from "vitest";
import { hasLongText, MAX_TOOL_TEXT } from "@/mcp/limits";
import { normGrade } from "@/modules/catalog";
import { parsePlan } from "@/modules/planning/plan";
import { joinMarks } from "@/modules/question-bank";

const GAP = " ".repeat(300_000);
/** Karesel kural bu uzunlukta dakikalar sürer; doğrusalı birkaç milisaniye. */
const quick = (work: () => unknown) => {
  const start = performance.now();
  work();
  expect(performance.now() - start).toBeLessThan(500);
};

describe("çok uzun metin sunucuyu oyalamaz", () => {
  it("düzey, hareke ve plan satırı", () => {
    quick(() => normGrade(`9${GAP}x`));
    quick(() => joinMarks(`a${GAP}b`));
    quick(() => parsePlan(`a${GAP}b`));
  });

  it("kurallar normal metinde aynı sonucu verir", () => {
    for (const g of ["9", "9.", "9 . sınıf", "9.sınıf", "09  sınıf", "9 sinif"]) expect(normGrade(g)).toBe("9");
    expect(normGrade("9 a")).toBe("9 a");
    expect(joinMarks("\u0646 \t\u064E a \u064E")).toBe("\u0646\u064E a\u064E");
    const old = (s: string) => s.split(/\s*[|\t]\s*/);
    for (const s of ["a | 3", "a|3", "a \t 3", "a \t | 3", "a | | 3", "a  |\t|  3", "a\t\t3", "a b"]) {
      const [topic, weeks] = old(s);
      const { lines, errors } = parsePlan(s);
      expect(errors).toEqual([]);
      expect(lines[0]).toMatchObject({ topic, weeks: Number(weeks || 1) });
    }
  });

  it("MCP iletisinde uzun metin reddedilir, görsel verisi sayılmaz", () => {
    const long = "x".repeat(MAX_TOOL_TEXT + 1);
    expect(hasLongText({ params: { arguments: { grade: long } } })).toBe(true);
    expect(hasLongText({ params: { arguments: { questions: [{ options: ["a", long] }] } } })).toBe(true);
    expect(hasLongText({ params: { arguments: { questions: [{ stem: "a", image: { base64: long } }] } } })).toBe(false);
  });
});
