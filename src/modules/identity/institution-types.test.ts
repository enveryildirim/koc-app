import { describe, expect, it } from "vitest";
import {
  ACTIVE_CAPABILITIES, CAPABILITIES, INSTITUTION_TYPES, TYPE_DEFAULTS, UNASSIGNED_DEFAULTS, capabilityChanges, featureOverrides, parseFeatures,
  resolveCapabilities,
} from "./institution-types";

describe("birim türleri", () => {
  /**
   * Bir türün varsayılanı değişirse yalnızca o türün satırı değişmeli. Görüntü değişince farkı okuyun:
   * başka bir türün satırı da değiştiyse ortak bir değişiklik o türü de etkiliyor demektir.
   */
  it("türlerin varsayılan yetenekleri", () => {
    for (const type of INSTITUTION_TYPES) expect(TYPE_DEFAULTS[type], type).toMatchSnapshot(type);
    expect(UNASSIGNED_DEFAULTS).toMatchSnapshot("atanmamış");
  });

  it("her tür her yeteneği tanımlar", () => {
    for (const defaults of [...Object.values(TYPE_DEFAULTS), UNASSIGNED_DEFAULTS]) expect(Object.keys(defaults).sort()).toEqual([...CAPABILITIES].sort());
  });

  it("atanmamış kayıt bugünkü gibi çalışır: ekranı etkileyen yetenekler eski ayarla aynı", () => {
    expect(resolveCapabilities(null, {}).periodCourses).toBe(false);
    expect(resolveCapabilities(null, parseFeatures('{"periodCourses":true}')).periodCourses).toBe(true);
    for (const c of ACTIVE_CAPABILITIES.filter((c) => c !== "periodCourses")) expect(resolveCapabilities(null, {})[c]).toBe(true);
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
    expect(featureOverrides(null, {}, { periodCourses: true })).toEqual({ periodCourses: true });
  });

  it("tür değişiminin önizlemesi", () => {
    const features = { periodCourses: true };
    expect(capabilityChanges(null, "OPEN_HIGH_SCHOOL", features).disabled).toEqual(
      ["commonExams", "schedule", "attendance", "homework", "assessments", "yearPlan", "mentors", "externalCourses", "successScore"],
    );
    expect(capabilityChanges(null, "OPEN_HIGH_SCHOOL", features).enabled).toEqual(["readiness", "credits"]);
    expect(capabilityChanges("OPEN_HIGH_SCHOOL", "OPEN_HIGH_SCHOOL", features)).toEqual({ enabled: [], disabled: [] });
  });
});
