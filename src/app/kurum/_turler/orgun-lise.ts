import type { Experience } from "./ortak";

/**
 * Örgün lise: liseye giden öğrencilerin etüdü, ödevi, okul notları ve devamı (kurum türleri planı, 3.1). Birim okulun
 * kendisi değil; okul dersleri "başka kurumda alınan ders" olarak takip edilir. Okul notları, okul devamsızlığı ve
 * performans görevi ekranları okul takibi paketiyle (Aşama 4) eklenir.
 */
export default {
  nav: [
    { title: "Bugün", items: ["ozet", "yoklama", "degerlendirme", "odevler"] },
    { title: "Sınavlar", items: ["denemeler", "soru-havuzu", "yapay-zeka"] },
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
} satisfies Experience;
