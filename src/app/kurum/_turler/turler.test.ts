import { describe, expect, it } from "vitest";
import { INSTITUTION_TYPES, parseFeatures, resolveCapabilities, type InstitutionType } from "@/modules/identity";
import { HELP_TOPICS } from "@/shared/help";
import { MCP_SETTINGS_PATH } from "@/shared/mcp";
import { analysisTabsFor, profileFor } from "./deneyim";

/** Türün varsayılan yetenekleriyle çözülmüş profil; anlık görüntüde okunur biçimde. */
function snapshot(type: InstitutionType | null, features = {}) {
  const profile = profileFor(type, resolveCapabilities(type, features));
  return {
    nav: profile.nav.map((g) => `${g.title}: ${g.links.map(([href, label]) => `${label} (${href})`).join(", ")}`),
    analysisTabs: profile.analysisTabs.map((t) => t.key),
    newExam: { title: profile.newExam.title, period: profile.newExam.period?.label ?? null, common: profile.newExam.common.map((o) => o.label) },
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

  it("türü seçilmemiş birimin menüsü ve sekmeleri bugünküyle aynı", () => {
    const profile = profileFor(null, resolveCapabilities(null, {}));
    expect(profile.nav).toEqual([
      { title: "Bugün", links: [["/kurum", "Özet"], ["/kurum/yoklama", "Yoklama"], ["/kurum/degerlendirme", "Sözlü ve yazılı"], ["/kurum/odevler", "Ödevler"]] },
      { title: "Sınavlar", links: [["/kurum/denemeler", "Denemeler"], ["/kurum/soru-havuzu", "Soru havuzu"], [MCP_SETTINGS_PATH, "Yapay zekâ bağlantısı"]] },
      { title: "Takip ve raporlar", links: [["/kurum/takip", "Haftalık takip"], ["/kurum/analiz", "Raporlar"], ["/kurum/veli-karnesi", "Veli raporları"]] },
      { title: "Planlama", links: [["/kurum/ders-programi", "Ders programı"], ["/kurum/takvim", "Takvim ve yıllık plan"]] },
      {
        title: "Kurum yönetimi",
        links: [
          ["/kurum/ogrenciler", "Öğrenciler"], ["/kurum/siniflar", "Sınıflar"], ["/kurum/personel", "Personel"],
          ["/kurum/dersler", "Dersler"], ["/kurum/egitim-yillari", "Eğitim yılları"], ["/kurum/mufredat", "Müfredat"],
        ],
      },
    ]);
    // Dönem denemeleri sekmesini veri belirler; dönem dersleri açık olsa da rapor yoksa görünmez (bugünkü gibi)
    const keys = (hasPeriodReports: boolean, features = {}) =>
      analysisTabsFor(profileFor(null, resolveCapabilities(null, features)), { hasPeriodReports }).map((t) => t.key);
    expect(keys(false)).toEqual(["progress", "combined", "score", "teachers", "plan", "attendance"]);
    expect(keys(true)).toEqual(["progress", "period", "combined", "score", "teachers", "plan", "attendance"]);
    expect(keys(false, { periodCourses: true })).toEqual(keys(false));
    expect(profile.newExam.period).toBeNull();
    expect(profileFor(null, resolveCapabilities(null, parseFeatures('{"periodCourses":true}'))).newExam.period?.key).toBe("period");
  });

  it("kapalı yetenek menüden ve sekmelerden çıkar, açılınca geri gelir", () => {
    const closed = snapshot("OPEN_HIGH_SCHOOL");
    const opened = snapshot("OPEN_HIGH_SCHOOL", { attendance: true, commonExams: true });
    expect(closed.nav.join()).not.toContain("Yoklama");
    expect(opened.nav.join()).toContain("Yoklama (/kurum/yoklama)");
    expect(closed.analysisTabs).toEqual(["period"]);
    expect(opened.analysisTabs).toEqual(["period", "progress", "combined", "attendance"]);
    expect(opened.newExam.common).toEqual(["Hazır deneme kaydet", "Soru havuzundan oluştur"]);
  });

  it("türe özgü yardım paragrafı bir yardım konusuna bağlı; yeteneği kapalıysa gösterilmez", () => {
    const topicPaths = new Set(HELP_TOPICS.flatMap((t) => t.paths));
    for (const type of INSTITUTION_TYPES) {
      for (const note of profileFor(type, resolveCapabilities(type, {})).help) expect(topicPaths, `${type} ${note.path}`).toContain(note.path);
    }
    expect(profileFor(null, resolveCapabilities(null, {})).help).toEqual([]);
    const paths = (features: object) => profileFor("OPEN_HIGH_SCHOOL", resolveCapabilities("OPEN_HIGH_SCHOOL", features)).help.map((n) => n.path);
    expect(paths({})).toContain("/kurum/denemeler");
    expect(paths({ periodCourses: false })).not.toContain("/kurum/denemeler");
    expect(paths({ periodCourses: false })).toContain("/kurum/siniflar");
  });

  it("türün listesinde olmayan sekme kendi adresinden açılır; dönem denemeleri için rapor gerekir", () => {
    const profile = profileFor("INTERNAL_COURSES", resolveCapabilities("INTERNAL_COURSES", {}));
    expect(analysisTabsFor(profile, { hasPeriodReports: false, active: "progress" }).map((t) => t.key)).toContain("progress");
    expect(analysisTabsFor(profile, { hasPeriodReports: false, active: "period" }).map((t) => t.key)).not.toContain("period");
    expect(analysisTabsFor(profile, { hasPeriodReports: true, active: "period" }).map((t) => t.key)).toContain("period");
    expect(analysisTabsFor(profile, { hasPeriodReports: true, yearId: "y1" })[0].href).toBe("/kurum/analiz?tab=score&year=y1");
  });
});
