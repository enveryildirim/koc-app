/**
 * Birimin deneyimini çözer: türün dosyası + birimin açık yetenekleri → menü, rapor sekmeleri, yeni deneme seçenekleri,
 * kurulum adımları ve terimler. Saf fonksiyon; sunucuda `deneyimFor` (sunucu.ts) birimin profilini okuyup bunu çağırır.
 */
import { EXAM_TYPES } from "@/modules/exams";
import type { ReportPeriod } from "@/modules/reporting";
import type { HelpVideo } from "@/shared/help";
import { INSTITUTION_TYPE_LABELS, type CapabilitySet, type InstitutionType } from "@/modules/identity";
import type { SetupSpec } from "@/modules/reporting/server";
import { ANALYSIS_TABS, NEW_EXAM_OPTIONS, PAGES, type AnalysisTabKey, type Experience, type Item, type NewExamKey, type PageKey } from "./ortak";
import ortaokul from "./ortaokul";
import orgunLise from "./orgun-lise";
import acikLise from "./acik-lise";
import dahili from "./dahili";

export const EXPERIENCES: Record<InstitutionType, Experience> = {
  MIDDLE_SCHOOL: ortaokul,
  HIGH_SCHOOL: orgunLise,
  OPEN_HIGH_SCHOOL: acikLise,
  INTERNAL_COURSES: dahili,
};

/** Menü grubu: [adres, ad] çiftleri (shared/ui/OrgNav ve arama bu biçimi kullanır). */
export type NavGroup = { title: string; links: [string, string][] };
export type AnalysisTab = { key: AnalysisTabKey; label: string; href: string };
export type NewExamOption = { key: NewExamKey; href: string; label: string; description: string };

export type Profile = {
  type: InstitutionType;
  capabilities: CapabilitySet;
  nav: NavGroup[];
  analysisTabs: AnalysisTab[];
  newExam: { title: string; period: NewExamOption | null; common: NewExamOption[]; commonHeading?: string; types: string[] };
  setup: SetupSpec[];
  labels: Experience["labels"];
  terms: string[];
  /** Sayfa yardımındaki türe özgü paragraflar (yeteneği kapalı olanlar çıkarılmış). */
  help: HelpNote[];
  /** Okul kayıtlarında kalma ve sorumluluk riski gösterilir (okul kayıtları açıksa). */
  schoolRisk: boolean;
  /** Yoklama ekranında gelmeyenlerin velisine aynı gün bildirim (yoklama ve veli raporları açıksa). */
  absenceNotice: boolean;
  /** Özet'te dönem akışı paneli (dönem dersleri açıksa). */
  periodFlow: boolean;
  /** Veli raporunun varsayılan sıklığı (birim ayarı yoksa). */
  reportPeriod: ReportPeriod;
};

/** Sayfa yardımına eklenen türe özgü paragraf: `path` yardım konusunun adres kalıbı. */
export type HelpNote = { path: string; text: string; video?: HelpVideo };

const split = <K extends string>(item: Item<K>): [K, string | undefined] => (typeof item === "string" ? [item, undefined] : item);
const allowed = (needs: readonly string[] | undefined, capabilities: CapabilitySet, hiddenBy?: readonly string[]) =>
  (!needs?.length || needs.some((c) => capabilities[c as keyof CapabilitySet])) && !hiddenBy?.some((c) => capabilities[c as keyof CapabilitySet]);

export function profileFor(type: InstitutionType, capabilities: CapabilitySet): Profile {
  const experience: Experience = EXPERIENCES[type];
  const nav = experience.nav
    .map(({ title, items }) => ({
      title,
      links: items.flatMap((item) => {
        const [key, label] = split<PageKey>(item);
        const page: { href: string; label: string; needs?: readonly string[]; hiddenBy?: readonly string[] } = PAGES[key];
        return allowed(page.needs, capabilities, page.hiddenBy) ? [[page.href, label ?? page.label] as [string, string]] : [];
      }),
    }))
    .filter((group) => group.links.length > 0);
  const analysisTabs = experience.analysisTabs.flatMap((item) => {
    const [key, label] = split<AnalysisTabKey>(item);
    const tab = ANALYSIS_TABS[key];
    return allowed(tab.needs, capabilities) ? [{ key, label: label ?? tab.label, href: tab.href }] : [];
  });
  const options = experience.newExam.options.flatMap((item) => {
    const [key, label] = split<NewExamKey>(item);
    const option = NEW_EXAM_OPTIONS[key];
    return allowed(option.needs, capabilities) ? [{ key, href: option.href, label: label ?? option.label, description: option.description }] : [];
  });
  return {
    type,
    capabilities,
    nav,
    analysisTabs,
    newExam: {
      title: experience.newExam.title,
      period: options.find((o) => o.key === "period") ?? null,
      common: options.filter((o) => o.key !== "period"),
      commonHeading: experience.newExam.commonHeading,
      types: (experience.newExam.types ?? Object.keys(EXAM_TYPES)).filter((t) => t in EXAM_TYPES),
    },
    setup: experience.setup.flatMap((item) => {
      if (typeof item === "string" || !("spec" in item)) return [item];
      return allowed(item.needs, capabilities, item.hiddenBy) ? [item.spec] : [];
    }),
    labels: experience.labels,
    terms: experience.terms,
    help: (experience.help ?? []).filter((note) => allowed(note.needs, capabilities)).map(({ path, text, video }) => (video ? { path, text, video } : { path, text })),
    schoolRisk: !!experience.schoolRisk && !!capabilities.schoolRecords,
    absenceNotice: !!experience.absenceNotice && !!capabilities.attendance && !!capabilities.parentReports,
    periodFlow: !!experience.periodFlow && !!capabilities.periodCourses,
    reportPeriod: experience.reportPeriod ?? "WEEKLY",
  };
}

/**
 * Raporlar sayfasının sekme şeridi. Dönem denemeleri sekmesi yeteneği açık birimde her zaman, diğerlerinde yalnızca
 * dönem denemesi raporu varsa görünür. Türün listesinde olmayan sekme de kendi adresinden açılır (veri kaybolmaz):
 * seçiliyse şeridin sonuna eklenir. Dönem denemeleri sekmesi bunun için rapor ister.
 */
export function analysisTabsFor(profile: Profile, { hasPeriodReports, yearId, active }: { hasPeriodReports: boolean; yearId?: string; active?: string }) {
  const tabs: { key: AnalysisTabKey; label: string; href: string }[] = profile.analysisTabs
    .filter((tab) => tab.key !== "period" || hasPeriodReports || profile.capabilities.periodCourses);
  const hidden = active && active in ANALYSIS_TABS && !tabs.some((tab) => tab.key === active) ? (active as AnalysisTabKey) : null;
  if (hidden && (hidden !== "period" || hasPeriodReports)) tabs.push({ key: hidden, label: ANALYSIS_TABS[hidden].label, href: ANALYSIS_TABS[hidden].href });
  return tabs.map((tab) => ({
    ...tab,
    href: yearId ? `${tab.href}${tab.href.includes("?") ? "&" : "?"}year=${encodeURIComponent(yearId)}` : tab.href,
  }));
}

/** Panel başlığı: "Kurum · Tür" (ör. "Örnek Kurum · Açık lise"). */
export function panelTitle(type: InstitutionType, group: { name: string }) {
  return `${group.name} · ${INSTITUTION_TYPE_LABELS[type]}`;
}
