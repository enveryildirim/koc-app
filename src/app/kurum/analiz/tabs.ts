/** Devamsızlık raporları ayrı bir adreste, diğer kurum raporlarıyla aynı sekme şeridinde. */
export const ANALYSIS_TABS = [
  { key: "progress", label: "Sınıf gelişimi", href: "/kurum/analiz?tab=progress" },
  { key: "combined", label: "Birleştirilmiş karne", href: "/kurum/analiz?tab=combined" },
  { key: "score", label: "Başarı skoru", href: "/kurum/analiz?tab=score" },
  { key: "teachers", label: "Öğretmenin derslerinde sınıf gelişimi", href: "/kurum/analiz?tab=teachers" },
  { key: "plan", label: "Yıllık plan", href: "/kurum/analiz?tab=plan" },
  { key: "attendance", label: "Devamsızlık raporları", href: "/kurum/raporlar" },
];
