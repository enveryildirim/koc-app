/** Devamsızlık raporları ayrı bir adreste, diğer kurum raporlarıyla aynı sekme şeridinde. */
const ANALYSIS_TABS = [
  { key: "progress", label: "Sınıf gelişimi", href: "/kurum/analiz?tab=progress" },
  { key: "period", label: "Dönem denemeleri", href: "/kurum/analiz?tab=period" },
  { key: "combined", label: "Birleştirilmiş karne", href: "/kurum/analiz?tab=combined" },
  { key: "score", label: "Başarı skoru", href: "/kurum/analiz?tab=score" },
  { key: "teachers", label: "Öğretmenin derslerinde sınıf gelişimi", href: "/kurum/analiz?tab=teachers" },
  { key: "plan", label: "Yıllık plan", href: "/kurum/analiz?tab=plan" },
  { key: "attendance", label: "Devamsızlık raporları", href: "/kurum/raporlar" },
];

export function analysisTabs(hasPeriodReports: boolean, yearId?: string) {
  return ANALYSIS_TABS.filter((tab) => tab.key !== "period" || hasPeriodReports).map((tab) => ({
    ...tab,
    href: yearId ? `${tab.href}${tab.href.includes("?") ? "&" : "?"}year=${encodeURIComponent(yearId)}` : tab.href,
  }));
}
