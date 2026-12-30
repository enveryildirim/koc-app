import { describe, expect, it } from "vitest";
import { INSTITUTION_TYPES, resolveCapabilities, type InstitutionType } from "@/modules/identity";
import { HELP_TOPICS, TYPE_HELP_VIDEOS } from "@/shared/help";
import { analysisTabsFor, profileFor } from "./deneyim";

/** Türün varsayılan yetenekleriyle çözülmüş profil; anlık görüntüde okunur biçimde. */
function snapshot(type: InstitutionType, features = {}) {
  const profile = profileFor(type, resolveCapabilities(type, features));
  return {
    nav: profile.nav.map((g) => `${g.title}: ${g.links.map(([href, label]) => `${label} (${href})`).join(", ")}`),
    analysisTabs: profile.analysisTabs.map((t) => t.key),
    newExam: { title: profile.newExam.title, period: profile.newExam.period?.label ?? null, common: profile.newExam.common.map((o) => o.label), types: profile.newExam.types },
    setup: profile.setup.map((s) => (typeof s === "string" ? s : `${s.key}${s.label ? `: ${s.label}` : ""}`)),
    labels: profile.labels,
  };
}

describe("birim türlerinin deneyimi", () => {
  /**
   * Her türün menüsü, rapor sekmeleri, yeni deneme seçenekleri ve kurulum adımları. Ortak bir değişiklik birden fazla
   * türün görüntüsünü değiştiriyorsa farkı okuyun: değişikliğin o türleri de etkilemesi bilerek mi?
   */
  it.each(INSTITUTION_TYPES)("%s", (type) => {
    expect(snapshot(type)).toMatchSnapshot();
  });

  it("dönem denemeleri sekmesi yeteneği açık birimde her zaman, diğerlerinde rapor varsa görünür", () => {
    const keys = (type: InstitutionType, hasPeriodReports: boolean) =>
      analysisTabsFor(profileFor(type, resolveCapabilities(type, {})), { hasPeriodReports }).map((t) => t.key);
    expect(keys("OPEN_HIGH_SCHOOL", false)).toEqual(["period", "distribution"]);
    expect(keys("HIGH_SCHOOL", false)).not.toContain("period");
  });

  it("kapalı yetenek menüden ve sekmelerden çıkar, açılınca geri gelir", () => {
    const closed = snapshot("OPEN_HIGH_SCHOOL");
    const opened = snapshot("OPEN_HIGH_SCHOOL", { attendance: true, commonExams: true });
    expect(closed.nav.join()).not.toContain("Yoklama");
    expect(opened.nav.join()).toContain("Yoklama (/kurum/yoklama)");
    expect(closed.analysisTabs).toEqual(["period", "distribution"]);
    expect(opened.analysisTabs).toEqual(["period", "distribution", "progress", "combined", "teachers", "attendance"]);
    expect(opened.newExam.common).toEqual(["Hazır deneme kaydet", "Soru havuzundan oluştur"]);
  });

  it("açık lisede değerlendirme açılınca sözlü ve yazılı, dersler ve puan cetvelleri menüye gelir", () => {
    const closed = snapshot("OPEN_HIGH_SCHOOL");
    const opened = snapshot("OPEN_HIGH_SCHOOL", { assessments: true });
    expect(closed.nav.join()).not.toContain("/kurum/degerlendirme");
    expect(closed.nav.join()).not.toContain("Puan cetvelleri");
    expect(opened.nav.join()).toContain("Sözlü ve yazılı (/kurum/degerlendirme)");
    expect(opened.nav.join()).toContain("Dersler (/kurum/dersler)");
    expect(opened.nav.join()).toContain("Puan cetvelleri (/kurum/puan-cetvelleri)");
  });

  it("AÖL aktarımı açılınca Excel ile dönem dersi aktarımının yerini menüde ve kurulumda AÖL alır", () => {
    const closed = snapshot("OPEN_HIGH_SCHOOL");
    const opened = snapshot("OPEN_HIGH_SCHOOL", { aolSync: true });
    expect(closed.nav.join()).toContain("Dönem dersleri (/kurum/ogrenciler/donem-dersleri)");
    expect(closed.nav.join()).not.toContain("AÖL aktarımı");
    expect(opened.nav.join()).toContain("AÖL aktarımı (/kurum/ogrenciler/aol-aktarimi)");
    expect(opened.nav.join()).not.toContain("/kurum/ogrenciler/donem-dersleri");
    expect(closed.setup).not.toContain("aol-bilgileri");
    expect(opened.setup).toEqual(expect.arrayContaining(["aol-bilgileri", "donem-dersleri: Dersleri AÖL'den çekin"]));
    expect(opened.setup).not.toContain("donem-dersleri");
  });

  it("türe özgü yardım paragrafı bir yardım konusuna bağlı; yeteneği kapalıysa gösterilmez", () => {
    const topicPaths = new Set(HELP_TOPICS.flatMap((t) => t.paths));
    for (const type of INSTITUTION_TYPES) {
      for (const note of profileFor(type, resolveCapabilities(type, {})).help) expect(topicPaths, `${type} ${note.path}`).toContain(note.path);
    }
    const paths = (features: object) => profileFor("OPEN_HIGH_SCHOOL", resolveCapabilities("OPEN_HIGH_SCHOOL", features)).help.map((n) => n.path);
    expect(paths({})).toContain("/kurum/denemeler");
    expect(paths({ periodCourses: false })).not.toContain("/kurum/denemeler");
    expect(paths({ periodCourses: false })).toContain("/kurum/siniflar");
  });

  it("türe özgü videoların her biri bir türün yardım paragrafında", () => {
    const used = new Set(INSTITUTION_TYPES.flatMap((type) => profileFor(type, resolveCapabilities(type, {})).help.flatMap((n) => (n.video ? [n.video.id] : []))));
    expect(Object.values(TYPE_HELP_VIDEOS).filter((v) => !used.has(v.id))).toEqual([]);
  });

  it("türün listesinde olmayan sekme kendi adresinden açılır; dönem denemeleri için rapor gerekir", () => {
    const profile = profileFor("INTERNAL_COURSES", resolveCapabilities("INTERNAL_COURSES", {}));
    expect(analysisTabsFor(profile, { hasPeriodReports: false, active: "progress" }).map((t) => t.key)).toContain("progress");
    expect(analysisTabsFor(profile, { hasPeriodReports: false, active: "period" }).map((t) => t.key)).not.toContain("period");
    expect(analysisTabsFor(profile, { hasPeriodReports: true, active: "period" }).map((t) => t.key)).toContain("period");
    expect(analysisTabsFor(profile, { hasPeriodReports: true, yearId: "y1" })[0].href).toBe("/kurum/analiz?tab=score&year=y1");
  });
});
