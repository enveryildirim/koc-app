import { describe, expect, it } from "vitest";
import {
  CAPABILITIES, INSTITUTION_TYPES, TYPE_DEFAULTS, capabilityChanges, featureOverrides, parseFeatures, resolveCapabilities, toInstitutionType,
} from "./institution-types";

describe("birim türleri", () => {
  /**
   * Bir türün varsayılanı değişirse yalnızca o türün satırı değişmeli. Görüntü değişince farkı okuyun:
   * başka bir türün satırı da değiştiyse ortak bir değişiklik o türü de etkiliyor demektir.
   */
  it("türlerin varsayılan yetenekleri", () => {
    for (const type of INSTITUTION_TYPES) expect(TYPE_DEFAULTS[type], type).toMatchSnapshot(type);
  });

  it("her tür her yeteneği tanımlar", () => {
    for (const defaults of Object.values(TYPE_DEFAULTS)) expect(Object.keys(defaults).sort()).toEqual([...CAPABILITIES].sort());
  });

  it("veritabanındaki tür okunurken bilinmeyen değer hata verir", () => {
    expect(toInstitutionType("OPEN_HIGH_SCHOOL")).toBe("OPEN_HIGH_SCHOOL");
    expect(() => toInstitutionType("GENERAL")).toThrow("Bilinmeyen birim türü: GENERAL");
  });
});

describe("yetenek çözümü", () => {
  it("türde sunulmayan yetenek ayardan bağımsız kapalı", () => {
    expect(resolveCapabilities("HIGH_SCHOOL", { periodCourses: true }).periodCourses).toBe(false);
    expect(resolveCapabilities("OPEN_HIGH_SCHOOL", {}).periodCourses).toBe(true);
    expect(resolveCapabilities("OPEN_HIGH_SCHOOL", { periodCourses: false }).periodCourses).toBe(false);
    expect(resolveCapabilities("HIGH_SCHOOL", { writtenItems: true }).writtenItems).toBe(true);
  });

  it("bozuk ya da bilinmeyen ayar sessizce atlanır", () => {
    expect(parseFeatures("{bozuk")).toEqual({});
    expect(parseFeatures("[]")).toEqual({});
    expect(parseFeatures('{"periodCourses":"evet","unknown":true,"homework":false}')).toEqual({ homework: false });
    expect(parseFeatures(null)).toEqual({});
  });

  it("yalnızca varsayılandan farklı ayar saklanır, gönderilmeyen ayar korunur", () => {
    expect(featureOverrides("OPEN_HIGH_SCHOOL", {}, { periodCourses: true, commonExams: true })).toEqual({ commonExams: true });
    expect(featureOverrides("OPEN_HIGH_SCHOOL", { commonExams: true }, { homework: true })).toEqual({ commonExams: true, homework: true });
    expect(featureOverrides("HIGH_SCHOOL", {}, { periodCourses: true })).toEqual({});
  });

  it("tür değişiminin önizlemesi", () => {
    const features = { periodCourses: true };
    expect(capabilityChanges("HIGH_SCHOOL", "OPEN_HIGH_SCHOOL", features).disabled).toEqual(
      ["commonExams", "schedule", "attendance", "homework", "assessments", "yearPlan", "mentors", "externalCourses", "successScore", "schoolRecords", "performanceTasks"],
    );
    expect(capabilityChanges("HIGH_SCHOOL", "OPEN_HIGH_SCHOOL", features).enabled).toEqual(["periodCourses", "readiness", "credits"]);
    expect(capabilityChanges("OPEN_HIGH_SCHOOL", "OPEN_HIGH_SCHOOL", features)).toEqual({ enabled: [], disabled: [] });
  });
});
