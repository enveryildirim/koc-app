import { TYPE_HELP_VIDEOS } from "@/shared/help/videos";
import type { Experience } from "./ortak";

/**
 * Ortaokul: ortaokula giden öğrencilerin etüdü, ödevi, okul notları ve devamı (kurum türleri planı, 3.2).
 * Okul takibi paketi (Aşama 4c) kalma ve sorumluluk riski olmadan; yeni deneme formlarında LGS ve Serbest şablonu.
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
  newExam: { title: "Yeni deneme", options: ["ready", "bank"], types: ["LGS", "SERBEST"] },
  setup: [
    "egitim-yili", "siniflar", { key: "personel", label: "Öğretmenleri ve etüt mesullerini ekleyin" }, "ogrenciler",
    { key: "dersler", hint: "Okulda alınan dersleri \"başka kurumda\" olarak işaretleyin; etüt mesulü notlarını girer." },
    { key: "program", label: "Etüt programını girin" }, "takvim", "ogretmen-girisi",
  ],
  labels: { classroom: "Sınıf", exam: "Deneme", term: "Dönem" },
  terms: ["1. dönem", "2. dönem"],
  absenceNotice: true,
  reportPeriod: "HALF_WEEK",
  help: [
    { path: "/kurum/veli-bulteni", text: "Ortaokulda veli raporu varsayılan olarak haftada iki kez hazırlanır: Pazartesi–Çarşamba ve Perşembe–Pazar. Kurum yöneticisi sayfanın üstündeki “Rapor sıklığı”ndan haftalık ya da iki haftalık yapabilir.", needs: ["parentReports"] },
    { path: "/kurum/yoklama", text: "Ortaokulda yoklamada “gelmedi” işaretlenen öğrenciler sayfanın üstünde “Gelmeyenler: veliye bildir” listesinde toplanır. Her veliye o gün gelinmeyen dersleri yazan tek mesaj gider; WhatsApp ya da kopyala ile gönderilir, bildirildi kaydı tutulur.", needs: ["attendance"], video: TYPE_HELP_VIDEOS.absenceNotice },
    { path: "/kurum", text: "Ortaokulda “Dikkat isteyenler”de okul devamsızlık sınırına yaklaşanlar ve notu düşen öğrenciler görünür: aynı derste son not (2. yazılı, 2. performans ya da dönem puanı) öncekinden 15 puan ya da daha fazla düşükse.", needs: ["schoolRecords"] },
    { path: "/kurum/odevler", text: "Ortaokulda yeni kayıtta “Tür”den “Performans görevi” seçilebilir: okulun verdiği görev ya da projenin teslimi öğrenci öğrenci izlenir, Özet’te teslimine kalan gün görünür.", needs: ["performanceTasks"], video: TYPE_HELP_VIDEOS.performanceTask },
    { path: "/kurum/takvim", text: "Okul yazılılarını “Tür” alanında “Okul yazılısı” seçerek girin; sınıfa bağlayabilirsiniz. Özet’te “yazılıya X gün” görünür.", needs: ["schoolRecords"] },
    { path: "/kurum/veli-karnesi", text: "Ortaokulda karnede “Okul notları ve devamsızlığı” bölümü de çıkar: dönem puanları, yıl sonu ortalaması ve okul devamsızlığı.", needs: ["schoolRecords"] },
  ],
  transferTemplate: "MEB_MIDDLE",
} satisfies Experience;
