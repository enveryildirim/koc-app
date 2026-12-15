import type { Experience } from "./ortak";

/**
 * Türü seçilmemiş birim (geçiş dönemi): bugünkü menü, sekmeler ve kurulum adımları. Türü olmayan birimler
 * kaldırılınca (kurum türleri planı, Aşama 2 sonu) bu dosya da kalkar.
 */
export default {
  nav: [
    { title: "Bugün", items: ["ozet", "yoklama", "degerlendirme", "odevler"] },
    { title: "Sınavlar", items: ["denemeler", "soru-havuzu", "yapay-zeka"] },
    { title: "Takip ve raporlar", items: ["takip", "raporlar", "veli"] },
    { title: "Planlama", items: ["program", "takvim"] },
    { title: "Kurum yönetimi", items: ["ogrenciler", "siniflar", "personel", "dersler", "egitim-yillari", "mufredat"] },
  ],
  analysisTabs: ["progress", "period", "combined", "score", "teachers", "plan", "attendance"],
  newExam: { title: "Yeni deneme", options: ["period", "ready", "bank"], commonHeading: "Ortak deneme" },
  setup: ["egitim-yili", "siniflar", "personel", "ogrenciler", "dersler", "program", "takvim", "ogretmen-girisi"],
  labels: { classroom: "Sınıf", exam: "Deneme" },
} satisfies Experience;
