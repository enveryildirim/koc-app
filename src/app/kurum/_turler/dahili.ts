import type { Experience } from "./ortak";

/**
 * Dahili ders: seviye grupları, devreler, haftalık müfredat, ezber, şifâhî ve tahriri imtihan (kurum türleri planı,
 * 3.4). Ezber çizelgesi, devre karnesi, seviye geçişi ve tahriri sonuç aktarımı Aşama 4b'de eklendi.
 */
export default {
  nav: [
    { title: "Bugün", items: ["ozet", "yoklama", ["degerlendirme", "Şifâhî ve tahriri"], "ezber", "odevler"] },
    { title: "Sınavlar", items: [["denemeler", "Tahriri imtihanlar"], "soru-havuzu", "yapay-zeka"] },
    { title: "Takip ve raporlar", items: ["takip", "raporlar", ["devre-karnesi", "Devre karnesi"], "seviye-gecisi", "veli"] },
    { title: "Planlama", items: ["program", ["takvim", "Takvim ve haftalık plan"]] },
    { title: "Yönetim", items: ["ogrenciler", ["siniflar", "Gruplar"], "personel", "dersler", "egitim-yillari", "mufredat", "puan-cetvelleri"] },
  ],
  analysisTabs: ["score", "teachers", "plan", "attendance"],
  newExam: {
    title: "Yeni tahriri imtihan",
    options: [["ready", "Hazır imtihan kaydet"], ["bank", "Soru havuzundan imtihan oluştur"]],
  },
  setup: [
    { key: "egitim-yili", label: "Eğitim yılını ve devreleri açın" },
    { key: "siniflar", label: "Seviye gruplarını ekleyin", hint: "Öğrenciler seviye gruplarına ek üye olarak katılır.", action: "Grup ekle" },
    { key: "personel", label: "Hocaları ve etüt mesullerini ekleyin", action: "Hoca ekle" },
    "ogrenciler",
    { key: "plan", label: "Haftalık planı içe aktarın", hint: "İşlenen konu, ezber ve geride kalan ders plana göre izlenir." },
    { key: "takvim", label: "İzin haftalarını ve dini günleri ekleyin" },
    "puan-cetvelleri", "ogretmen-girisi",
  ],
  labels: { classroom: "Grup", exam: "Tahriri imtihan", term: "Devre" },
  terms: ["1. devre", "2. devre", "Yaz devresi"],
  help: [
    {
      path: "/kurum/egitim-yillari",
      text: "Dahili derste yılın dönemleri “Devreler” adıyla görünür. “Önerilenleri doldur” 1. devre, 2. devre ve yaz devresini yıla eşit böler; tarihleri devre takviminize göre düzeltin. Devre karnesi ve Özet’teki devre haftası buradan hesaplanır. Yeni yıla aktarımda “Seviye geçişi” kararları kullanılır: kalan aynı gruba, geçen bir üst seviyeye önerilir.",
    },
    {
      path: "/kurum/siniflar",
      text: "Dahili derste sınıflar menüde “Gruplar” adıyla görünür (ör. seviye grupları). Öğrenci ana grubunda kalıp başka bir gruba ek üye olarak da katılabilir.",
    },
    {
      path: "/kurum/degerlendirme",
      text: "Dahili derste bu sayfa menüde “Şifâhî ve tahriri” adıyla görünür: sözlü (şifâhî) ve yazılı (tahriri) değerlendirmeler “Puan cetvelleri”ndeki ölçütlerle puanlanır. Türkiye geneli tahriri imtihan sonuçları “Excel’den yazılı aktar” ile gelir.",
      needs: ["assessments"],
    },
    { path: "/kurum/denemeler", text: "Dahili derste denemeler menüde “Tahriri imtihanlar” adıyla görünür.", needs: ["commonExams"] },
    {
      path: "/kurum/odevler",
      text: "Ezber parçaları da birer ödev olarak bu listede görünür; işaretlemesi “Ezber çizelgesi”nden toplu yapılır. Ezberde durumlar “Verdi”, “Eksik”, “Veremedi” diye okunur.",
      needs: ["memorization"],
    },
    {
      path: "/kurum/takvim/plan",
      text: "Dahili derste haftalık plan işlenen konuyu ve geride kalan dersi izlemek için kullanılır; izin haftaları takvimden okunur.",
      needs: ["yearPlan"],
    },
  ],
  transferTemplate: "INTERNAL_LEVELS",
} satisfies Experience;
