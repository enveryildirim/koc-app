import { describe, expect, it } from "vitest";
import { levelKey, normGrade, SUBJECT_KINDS, subjectKey } from "@/modules/catalog";
import { isTransferTemplate, templateCatalog, TRANSFER_TEMPLATES, type TransferTemplateKey } from "./templates";

describe("Hazır şablonlar", () => {
  const keys = Object.keys(TRANSFER_TEMPLATES) as TransferTemplateKey[];

  it("her şablonda ders ve düzey katalogda tekil, türü geçerli", () => {
    for (const key of keys) {
      const { subjects, levels } = templateCatalog(key);
      expect(subjects.length).toBeGreaterThan(0);
      expect(new Set(subjects.map((s) => subjectKey(s.name))).size).toBe(subjects.length);
      expect(subjects.every((s) => SUBJECT_KINDS.includes(s.kind))).toBe(true);
      expect(new Set(levels.map((l) => levelKey(normGrade(l.name)))).size).toBe(levels.length);
    }
  });

  it("bilinmeyen şablon adı reddedilir", () => {
    expect(isTransferTemplate("MEB_MIDDLE")).toBe(true);
    expect(isTransferTemplate("toString")).toBe(false);
    expect(isTransferTemplate("YOK")).toBe(false);
  });
});
