import type { Experience } from "./ortak";

/**
 * Dahili ders: seviye grupları, devreler, haftalık müfredat, ezber, şifâhî ve tahriri imtihan (kurum türleri planı,
 * 3.4). Ezber çizelgesi ve devre karnesi dahili paketiyle (Aşama 4) eklenir.
 */
export default {
  nav: [
    { title: "Bugün", items: ["ozet", "yoklama", ["degerlendirme", "Şifâhî ve tahriri"], "odevler"] },
    { title: "Sınavlar", items: [["denemeler", "Tahriri imtihanlar"], "soru-havuzu", "yapay-zeka"] },
    { title: "Takip ve raporlar", items: ["takip", "raporlar", "veli"] },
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
  labels: { classroom: "Grup", exam: "Tahriri imtihan" },
} satisfies Experience;
