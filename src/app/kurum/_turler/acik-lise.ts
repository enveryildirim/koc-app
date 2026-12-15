import type { Experience } from "./ortak";

/**
 * Açık lise (AÖL): öğrencilerin dönem dersleri, kişisel denemeleri ve sınava hazırlığı (kurum türleri planı, 3.3).
 * Hazırlık matrisi, ders dağılımı ve kredi ekranları açık lise paketiyle (Aşama 4) eklenir. Takviye dersi, yoklama,
 * ödev ve ortak deneme isteğe bağlıdır: yeteneği açılırsa menüde görünür.
 */
export default {
  nav: [
    { title: "Bugün", items: ["ozet", "yoklama", "odevler"] },
    { title: "Sınavlar", items: [["denemeler", "Dönem denemeleri"], "soru-havuzu", "yapay-zeka"] },
    { title: "Takip ve raporlar", items: ["takip", "raporlar", "veli"] },
    { title: "Planlama", items: ["program", ["takvim", "Takvim"]] },
    {
      title: "Yönetim",
      items: ["ogrenciler", "donem-dersleri", ["siniflar", "Öğretim grupları"], "personel", "katalog", "egitim-yillari", "mufredat"],
    },
  ],
  analysisTabs: ["period", "progress", "combined", "teachers", "plan", "attendance"],
  newExam: { title: "Yeni deneme", options: ["period", "ready", "bank"], commonHeading: "Ortak deneme" },
  setup: [
    { key: "egitim-yili", label: "Eğitim yılını ve AÖL dönemini açın" },
    { key: "katalog", hint: "AÖL ders kodlarıyla kataloğu kurun; dönemlik ders aktarımı kodlarla eşleşir." },
    "ogrenciler", "donem-dersleri", "soru-havuzu",
  ],
  labels: { classroom: "Öğretim grubu", exam: "Deneme" },
} satisfies Experience;
