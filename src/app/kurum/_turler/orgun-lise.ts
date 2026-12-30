import { TYPE_HELP_VIDEOS } from "@/shared/help/videos";
import type { Experience } from "./ortak";

/**
 * Örgün lise: liseye giden öğrencilerin etüdü, ödevi, okul notları ve devamı (kurum türleri planı, 3.1). Birim okulun
 * kendisi değil; okul dersleri "başka kurumda alınan ders" olarak takip edilir. Okul notları ve okul devamsızlığı
 * Aşama 4c'de geldi; performans görevi ekranı aynı paketle eklenir.
 */
export default {
  nav: [
    { title: "Bugün", items: ["ozet", "yoklama", "degerlendirme", "odevler"] },
    { title: "Sınavlar", items: ["denemeler", "soru-havuzu", "yapay-zeka"] },
    { title: "Okul", items: ["okul-notlari", "okul-devamsizligi"] },
    { title: "Takip ve raporlar", items: ["takip", "raporlar", "devre-karnesi", "veli"] },
    { title: "Planlama", items: [["program", "Ders ve etüt programı"], "takvim"] },
    { title: "Yönetim", items: ["ogrenciler", "siniflar", "personel", "dersler", "egitim-yillari", "mufredat"] },
  ],
  analysisTabs: ["attendance", "score", "progress", "combined", "teachers", "plan"],
  newExam: { title: "Yeni deneme", options: ["ready", "bank"], types: ["TYT", "AYT", "SERBEST"] },
  setup: [
    "egitim-yili", "siniflar", { key: "personel", label: "Öğretmenleri ve etüt mesullerini ekleyin" }, "ogrenciler",
    { key: "dersler", hint: "Okulda alınan dersleri \"başka kurumda\" olarak işaretleyin; etüt mesulü notlarını girer." },
    { key: "program", label: "Etüt programını girin" }, "takvim", "ogretmen-girisi",
  ],
  labels: { classroom: "Sınıf", exam: "Deneme", term: "Dönem" },
  terms: ["1. dönem", "2. dönem"],
  schoolRisk: true,
  help: [
    { path: "/kurum/odevler", text: "Örgün lisede yeni kayıtta “Tür”den “Performans görevi” seçilebilir: okulun verdiği görev ya da projenin teslimi öğrenci öğrenci izlenir, Özet’te teslimine kalan gün görünür.", needs: ["performanceTasks"], video: TYPE_HELP_VIDEOS.performanceTask },
    { path: "/kurum/takvim", text: "Okul yazılılarını “Tür” alanında “Okul yazılısı” seçerek girin; sınıfa bağlayabilirsiniz. Özet’te “yazılıya X gün” görünür.", needs: ["schoolRecords"] },
    { path: "/kurum/veli-karnesi", text: "Örgün lisede karnede “Okul notları ve devamsızlığı” bölümü de çıkar: dönem puanları, yıl sonu ortalaması, okul devamsızlığı ve zayıf ders varsa sorumluluk ya da sınıf tekrarı riski.", needs: ["schoolRecords"] },
    { path: "/kurum", text: "Örgün lisede “Dikkat isteyenler”de okul devamsızlık sınırına yaklaşan ve yıl sonu ortalaması 50’nin altında dersi olan öğrenciler listelenir. “Notu düşen öğrenciler”de son notu öncekinden 15 puan ya da daha fazla düşenler görünür.", needs: ["schoolRecords"] },
  ],
  transferTemplate: "MEB_HIGH",
} satisfies Experience;
