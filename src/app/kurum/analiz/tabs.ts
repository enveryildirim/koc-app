/** Analiz sekmeleri. Devam raporları ayrı bir adreste (/kurum/raporlar) ama burada sekme olarak görünür. */
export const ANALYSIS_TABS = [
  { key: "progress", label: "Sınıf gelişimi", href: "/kurum/analiz?tab=progress" },
  { key: "combined", label: "Birleştirilmiş karne", href: "/kurum/analiz?tab=combined" },
  { key: "score", label: "Başarı skoru", href: "/kurum/analiz?tab=score" },
  { key: "teachers", label: "Öğretmen & ders performansı", href: "/kurum/analiz?tab=teachers" },
  { key: "plan", label: "Yıllık plan", href: "/kurum/analiz?tab=plan" },
  { key: "attendance", label: "Devam raporları", href: "/kurum/raporlar" },
];
