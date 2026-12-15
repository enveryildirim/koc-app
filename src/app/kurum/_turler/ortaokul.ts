import type { Experience } from "./ortak";

/**
 * Ortaokul: ortaokula giden öğrencilerin etüdü, ödevi, okul notları ve devamı (kurum türleri planı, 3.2).
 * Okul notları ve okul devamsızlığı Aşama 4c'de geldi; performans görevi ekranı aynı paketle eklenir.
 */
export default {
  nav: [
    { title: "Bugün", items: ["ozet", "yoklama", "degerlendirme", "odevler"] },
    { title: "Sınavlar", items: ["denemeler", "soru-havuzu", "yapay-zeka"] },
    { title: "Okul", items: ["okul-notlari", "okul-devamsizligi"] },
    { title: "Takip ve raporlar", items: ["takip", "raporlar", "veli"] },
    { title: "Planlama", items: [["program", "Ders ve etüt programı"], "takvim"] },
    { title: "Yönetim", items: ["ogrenciler", "siniflar", "personel", "dersler", "egitim-yillari", "mufredat"] },
  ],
  analysisTabs: ["attendance", "score", "progress", "combined", "teachers", "plan"],
  newExam: { title: "Yeni deneme", options: ["ready", "bank"] },
  setup: [
    "egitim-yili", "siniflar", { key: "personel", label: "Öğretmenleri ve etüt mesullerini ekleyin" }, "ogrenciler",
    { key: "dersler", hint: "Okulda alınan dersleri \"başka kurumda\" olarak işaretleyin; etüt mesulü notlarını girer." },
    { key: "program", label: "Etüt programını girin" }, "takvim", "ogretmen-girisi",
  ],
  labels: { classroom: "Sınıf", exam: "Deneme", term: "Dönem" },
  terms: ["1. dönem", "2. dönem"],
  help: [
    { path: "/kurum/veli-karnesi", text: "Ortaokulda karnede “Okul notları ve devamsızlığı” bölümü de çıkar: dönem puanları, yıl sonu ortalaması ve okul devamsızlığı.", needs: ["schoolRecords"] },
  ],
} satisfies Experience;
