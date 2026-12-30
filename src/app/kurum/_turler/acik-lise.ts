import type { Experience } from "./ortak";

/**
 * Açık lise (AÖL): öğrencilerin dönem dersleri, kişisel denemeleri ve sınava hazırlığı (kurum türleri planı, 3.3).
 * Hazırlık matrisi ve ders dağılımı açık lise paketinin ilk parçasıyla geldi (Aşama 4a); kredi ekranı sonra. Takviye dersi, yoklama,
 * ödev ve ortak deneme isteğe bağlıdır: yeteneği açılırsa menüde görünür.
 */
export default {
  nav: [
    { title: "Bugün", items: ["ozet", "hazirlik", "yoklama", "degerlendirme", "odevler"] },
    { title: "Sınavlar", items: [["denemeler", "Dönem denemeleri"], "soru-havuzu", "yapay-zeka"] },
    { title: "Takip ve raporlar", items: ["takip", "raporlar", "devre-karnesi", "veli"] },
    { title: "Planlama", items: ["program", ["takvim", "Takvim"]] },
    {
      title: "Yönetim",
      items: ["ogrenciler", "aol-aktarimi", "donem-dersleri", ["siniflar", "Öğretim grupları"], "personel", "birim-dersleri", "katalog", "egitim-yillari", "mufredat", "puan-cetvelleri"],
    },
  ],
  analysisTabs: ["period", "distribution", "progress", "combined", "teachers", "plan", "attendance"],
  newExam: { title: "Yeni deneme", options: ["period", "ready", "bank"], commonHeading: "Ortak deneme" },
  setup: [
    { key: "egitim-yili", label: "Eğitim yılını ve AÖL dönemini açın" },
    { key: "katalog", hint: "AÖL ders kodlarıyla kataloğu kurun; dönemlik ders aktarımı kodlarla eşleşir." },
    "ogrenciler",
    { spec: "donem-dersleri", hiddenBy: ["aolSync"] },
    { spec: "aol-bilgileri", needs: ["aolSync"] },
    {
      spec: { key: "donem-dersleri", label: "Dersleri AÖL'den çekin", hint: "Her öğrencinin bu dönem aldığı dersler AÖL öğrenci sisteminden alınır; dönem denemesi bunlardan hazırlanır.", action: "AÖL aktarımını aç" },
      needs: ["aolSync"],
    },
    "soru-havuzu",
  ],
  labels: { classroom: "Öğretim grubu", exam: "Deneme", term: "Dönem" },
  periodFlow: true,
  terms: ["1. dönem", "2. dönem", "3. dönem"],
  help: [
    { path: "/kurum", text: "Açık lisede Özet'in üstündeki “Dönem akışı” dönemin beş adımını sırayla gösterir: dersler, soru setleri, dönem denemeleri, hazırlık ve resmî sonuç. Sıradaki işin düğmesi koyu renktedir. Yoklama, ödev ve ders programı bölümleri birimde bu özellikler açıldığında görünür." },
    { path: "/kurum/hazirlik", text: "“Soru kapsamı” sekmesi bu dönem alınan her ders için soru havuzundaki kullanılabilir soru sayısını gösterir. Hiç sorusu olmayan dersten dönem denemesi kitapçığı hazırlanamaz." },
    {
      path: "/kurum/denemeler",
      text: "Açık lisede bu sayfa menüde “Dönem denemeleri” adıyla görünür. Her öğrenciye bu dönem aldığı derslerden kişisel kitapçık hazırlanır; öğrencilerin dersleri “Dönem dersleri” sayfasından gelir.",
      needs: ["periodCourses"],
    },
    {
      path: "/kurum/ogrenciler/donem-dersleri",
      text: "Açık lisede dönem denemesi kitapçıkları bu listeye göre hazırlanır. Dersler “Ders kataloğu”ndaki kodlarla eşleşir.",
      needs: ["periodCourses"],
    },
    { path: "/kurum/takvim", text: "AÖL dönem sınavı ve e-Sınav tarihlerini “Tür” alanında “Resmî sınav” seçerek, “Kimin için” alanını “Tüm kurum” bırakarak girin. Sınava kalan gün Özet’te ve Hazırlık sayfasında görünür." },
    { path: "/kurum/veli-karnesi", text: "Açık lisede karnede “Sınava hazırlık” bölümü de çıkar: hazır olmadığı dersler, resmî sınava kalan gün, girilmişse resmî sonuçlar ve önceki kredi girilmişse mezuniyete kalan kredi." },
    { path: "/kurum/siniflar", text: "Açık lisede sınıflar menüde “Öğretim grupları” adıyla görünür." },
    { path: "/kurum/analiz", text: "Açık lisede Raporlar “Dönem denemeleri” sekmesiyle açılır. “Ders dağılımı” bu dönem hangi dersi kaç öğrencinin aldığını gösterir.", needs: ["periodCourses"] },
  ],
} satisfies Experience;
