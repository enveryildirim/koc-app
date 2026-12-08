import type { HowToSpec } from "./types";

/**
 * Nasıl yapılır videolarının senaryoları. Her video bir kompozisyondur (id = dosya adı).
 * Görüntü ve hedef adları capture/howto.mjs içindeki shot(…) çağrılarıyla aynıdır.
 */
export const HOWTOS: HowToSpec[] = [
  {
    id: "yoklama-almak",
    title: "Yoklama almak",
    who: "Öğretmen · telefon",
    steps: ["Kişisel bağlantınızla girin; bugünün dersleri listelenir.", "Yoklaması bekleyen derse dokunun.", "Gelmeyen öğrencilere dokunun.", "“Kaydet”e basın."],
    segments: [
      {
        device: "phone",
        seconds: 15,
        beats: [
          { at: 0, shot: "yoklama-bugun", step: 1 },
          { at: 2.6, step: 2, highlight: ["yoklama-bugun.lesson"] },
          { at: 4.2, cursor: "yoklama-bugun.lesson", click: true, highlight: [] },
          { at: 4.5, shot: "yoklama-ders" },
          { at: 5.6, step: 3 },
          { at: 6.6, cursor: "yoklama-ders.student", click: true },
          { at: 6.8, shot: "yoklama-isaretli", highlight: ["yoklama-isaretli.a"] },
          { at: 8.0, cursor: "yoklama-isaretli.b", click: true, highlight: ["yoklama-isaretli.a", "yoklama-isaretli.b"] },
          { at: 9.6, step: 4, highlight: [] },
          { at: 10.6, cursor: "yoklama-isaretli.save", click: true },
          { at: 11.0, shot: "yoklama-kaydedildi" },
          { at: 11.5, highlight: ["yoklama-kaydedildi.lesson"] },
        ],
      },
    ],
  },
  {
    id: "odev-vermek",
    title: "Ödev vermek ve işaretlemek",
    who: "Yönetici · Ödevler",
    steps: ["“+ Ödev ver”e basın; sınıfı ve dersi seçin.", "Başlığı ve teslim tarihini yazıp “Ödevi ver”e basın.", "Teslim günü ödeve tıklayın, “Tümünü “Yaptı” işaretle”ye basın.", "Yapmayanı ve eksik yapanı değiştirin; her tık kaydedilir."],
    segments: [
      {
        device: "desktop",
        seconds: 24,
        beats: [
          { at: 0, shot: "odev-form", step: 1 },
          { at: 1.0, focus: ["odev-form.card"], highlight: ["odev-form.cls"] },
          { at: 3.4, shot: "odev-form-dolu", step: 2, highlight: ["odev-form-dolu.fields"] },
          { at: 6.4, cursor: "odev-form-dolu.submit", click: true, highlight: [] },
          { at: 6.7, shot: "odev-verildi", highlight: ["odev-verildi.done"] },
          { at: 8.2, focus: ["odev-verildi.done", "odev-verildi.row"], zoom: 1.3, highlight: ["odev-verildi.row"] },
          { at: 10.8, shot: "odev-detay", step: 3, focus: "all", highlight: [] },
          { at: 12.6, cursor: "odev-detay.all", click: true },
          { at: 13.0, shot: "odev-isaretli" },
          { at: 14.4, step: 4, focus: ["odev-isaretli.summary", "odev-isaretli.b"], highlight: ["odev-isaretli.a", "odev-isaretli.b"] },
          { at: 19.0, focus: ["odev-isaretli.summary"], zoom: 2.2, highlight: ["odev-isaretli.summary"] },
        ],
      },
    ],
  },
  {
    id: "puan-girmek",
    title: "Sözlü ve yazılı notu girmek",
    who: "Öğretmen · telefon",
    steps: ["“Sözlü ve yazılı”da dersin yanındaki “Başlat”a dokunun.", "Türü ve puan cetvelini seçip “Başlat ve puan gir”e dokunun.", "Her kriter için puana dokunun.", "“Kaydet ve sonraki” ile sıradaki öğrenciye geçin."],
    segments: [
      {
        device: "phone",
        seconds: 20,
        beats: [
          { at: 0, shot: "puan-dersler", step: 1 },
          { at: 2.4, cursor: "puan-dersler.start", click: true },
          { at: 2.7, shot: "puan-form", step: 2, highlight: ["puan-form.type", "puan-form.rubric"] },
          { at: 6.0, cursor: "puan-form.submit", click: true, highlight: [] },
          { at: 6.3, shot: "puan-ogrenci", step: 3 },
          { at: 8.0, cursor: "puan-ogrenci.first", click: true },
          { at: 8.3, shot: "puan-dolu" },
          { at: 11.0, step: 4, highlight: ["puan-dolu.save"] },
          { at: 12.6, cursor: "puan-dolu.save", click: true, highlight: [] },
          { at: 12.9, shot: "puan-kaydedildi" },
          { at: 13.6, highlight: ["puan-kaydedildi.a", "puan-kaydedildi.b", "puan-kaydedildi.count"] },
        ],
      },
    ],
  },
  {
    id: "sinif-ogrenci-eklemek",
    title: "Sınıf ve öğrenci eklemek",
    who: "Yönetici · Sınıflar ve Öğrenciler",
    steps: ["Sınıflar → “+ Yeni sınıf”: adı ve düzeyi yazıp kaydedin.", "Excel'de Ad, Soyad ve Sınıf sütunlarını hazırlayın; numara boş kalabilir.", "Öğrenciler → “Excel'den yükle” → “Excel / CSV seç”.", "Önizlemeye bakıp “… öğrenciyi yükle”ye basın."],
    segments: [
      {
        device: "desktop",
        seconds: 30,
        beats: [
          { at: 0, shot: "sinif-form", step: 1, focus: ["sinif-form.name", "sinif-form.save"], highlight: ["sinif-form.name", "sinif-form.level"] },
          { at: 3.6, cursor: "sinif-form.save", click: true, highlight: [] },
          { at: 3.9, shot: "sinif-eklendi", focus: "all" },
          { at: 4.6, highlight: ["sinif-eklendi.row"] },
          { at: 7.4, shot: "ogrenci-excel", step: 2, focus: ["ogrenci-excel.header"], zoom: 1.4, highlight: ["ogrenci-excel.header"] },
          { at: 12.4, shot: "ogrenci-yukle", step: 3, focus: "all", highlight: [] },
          { at: 14.2, cursor: "ogrenci-yukle.pick", click: true, highlight: ["ogrenci-yukle.pick"] },
          { at: 15.4, shot: "ogrenci-onizleme", step: 4, highlight: [] },
          { at: 16.6, focus: ["ogrenci-onizleme.title", "ogrenci-onizleme.upload"], zoom: 1.4 },
          { at: 19.4, cursor: "ogrenci-onizleme.upload", click: true },
          { at: 19.8, shot: "ogrenci-yuklendi", focus: ["ogrenci-yuklendi.done"], zoom: 1.6, highlight: ["ogrenci-yuklendi.done"] },
          { at: 23.4, shot: "ogrenci-liste", focus: ["ogrenci-liste.first", "ogrenci-liste.last"], zoom: 1.4, highlight: [] },
        ],
      },
    ],
  },
  {
    id: "ders-programi",
    title: "Ders programını girmek",
    who: "Yönetici · Ders programı",
    steps: ["Sınıfı seçin; günün altındaki “+ Saat ekle”ye basın.", "Dersi seçin; öğretmen dersten gelir.", "Günleri ve saati seçin; aynı saat her seçilen güne eklenir.", "Kaydedin; ders, programda yerini alır."],
    segments: [
      {
        device: "desktop",
        seconds: 21,
        beats: [
          { at: 0, shot: "program-sinif", step: 1, highlight: ["program-sinif.chip"] },
          { at: 3.0, cursor: "program-sinif.add", click: true, highlight: [] },
          { at: 3.3, shot: "program-form", step: 2, focus: ["program-form.course", "program-form.save"], highlight: ["program-form.course"] },
          { at: 7.2, step: 3, highlight: ["program-form.days", "program-form.start", "program-form.times"] },
          { at: 12.0, step: 4, highlight: [] },
          { at: 12.8, cursor: "program-form.save", click: true },
          { at: 13.2, shot: "program-eklendi", focus: "all" },
          { at: 14.0, highlight: ["program-eklendi.a", "program-eklendi.b"] },
        ],
      },
    ],
  },
  {
    id: "ogretmen-eklemek",
    title: "Öğretmen eklemek",
    who: "Yönetici · Personel",
    steps: ["Personel → “+ Öğretmen ekle”: ad soyad ve branşı yazıp kaydedin.", "Öğretmenin satırında “Link oluştur”a basın.", "Bağlantıyı “Kopyala” ya da “WhatsApp” ile öğretmene gönderin; şifre gerekmez."],
    segments: [
      {
        device: "desktop",
        seconds: 18,
        beats: [
          { at: 0, shot: "ogretmen-form", step: 1, highlight: ["ogretmen-form.name", "ogretmen-form.branch"] },
          { at: 3.4, cursor: "ogretmen-form.save", click: true, highlight: [] },
          { at: 3.7, shot: "ogretmen-eklendi", step: 2, focus: ["ogretmen-eklendi.row"], zoom: 1.5, highlight: ["ogretmen-eklendi.row"] },
          { at: 7.0, cursor: "ogretmen-eklendi.create", click: true, highlight: [] },
          { at: 7.3, shot: "ogretmen-link", step: 3 },
          { at: 8.0, highlight: ["ogretmen-link.copy", "ogretmen-link.whatsapp"] },
        ],
      },
    ],
  },
  {
    id: "deneme-sonucu-yuklemek",
    title: "Deneme sonuçlarını yüklemek",
    who: "Yönetici · Denemeler",
    steps: ["Yeni deneme → “Hazır deneme kaydet”: adı, türü ve kitapçığı seçin.", "Her bölümün cevap anahtarını yazıp kaydedin.", "“Sonuç gir” → “Okuyucu dosyası yükle”: optik okuyucunun dosyasını seçin.", "Eşleşmeye bakıp sonuçları kaydedin; sıralı liste hazır."],
    segments: [
      {
        device: "desktop",
        seconds: 30,
        beats: [
          { at: 0, shot: "deneme-form", step: 1, focus: ["deneme-form.name", "deneme-form.create"], highlight: ["deneme-form.name", "deneme-form.type"] },
          { at: 3.6, cursor: "deneme-form.create", click: true, highlight: [] },
          { at: 3.9, shot: "deneme-anahtar", step: 2, focus: ["deneme-anahtar.section"], highlight: ["deneme-anahtar.key"] },
          { at: 9.0, shot: "deneme-dosya", step: 3, focus: "all", highlight: ["deneme-dosya.tab"] },
          { at: 11.4, cursor: "deneme-dosya.pick", click: true, highlight: [] },
          { at: 11.8, shot: "deneme-onizleme", step: 4, focus: ["deneme-onizleme.title", "deneme-onizleme.save"] },
          { at: 15.4, cursor: "deneme-onizleme.save", click: true },
          { at: 15.8, shot: "deneme-kaydedildi", focus: ["deneme-kaydedildi.done", "deneme-kaydedildi.list"], zoom: 1.8, highlight: ["deneme-kaydedildi.done"] },
          { at: 18.8, cursor: "deneme-kaydedildi.list", click: true, highlight: [] },
          { at: 19.2, shot: "deneme-sonuclar", focus: "all" },
          { at: 20.6, focus: ["deneme-sonuclar.top", "deneme-sonuclar.third"], zoom: 1.4, highlight: ["deneme-sonuclar.top"] },
        ],
      },
    ],
  },
  {
    id: "veli-raporu-gondermek",
    title: "Haftalık veli raporunu göndermek",
    who: "Yönetici · Veli raporları",
    steps: ["“Veli raporları” → “Haftalık veli raporu”: sınıfı seçin.", "İlk seferde “… karne bağlantısı oluştur”a basın.", "“Sıradaki: …, WhatsApp” ile mesajları sırayla gönderin.", "Veli, mesajdaki bağlantıdan karneyi telefonda açar."],
    segments: [
      {
        device: "desktop",
        seconds: 19,
        beats: [
          { at: 0, shot: "veli-liste", step: 1, highlight: ["veli-liste.chip"] },
          { at: 3.0, step: 2, highlight: ["veli-liste.create"] },
          { at: 4.8, cursor: "veli-liste.create", click: true, highlight: [] },
          { at: 5.1, shot: "veli-hazir", step: 3 },
          { at: 6.0, focus: ["veli-hazir.next", "veli-hazir.card"], zoom: 1.3, highlight: ["veli-hazir.next"] },
          { at: 9.6, cursor: "veli-hazir.next", click: true, highlight: [] },
          { at: 9.9, shot: "veli-gonderildi" },
          { at: 10.6, highlight: ["veli-gonderildi.count", "veli-gonderildi.badge"] },
        ],
      },
      {
        device: "phone",
        seconds: 7,
        beats: [{ at: 0, shot: "veli-telefon", step: 4 }],
      },
    ],
  },
  {
    id: "pdf-den-soru",
    title: "PDF'den soru havuzuna soru eklemek",
    who: "Yönetici · Soru havuzu",
    steps: ["“+ Soru ekle” → “PDF veya fotoğraftan kes”: dosyayı seçip yükleyin.", "Sorular kendiliğinden kutulanır; gerekirse kutuyu düzeltin.", "Dersi, konuyu ve düzeyi seçin; her sorunun cevabını işaretleyin.", "“Havuza ekle”ye basın."],
    segments: [
      {
        device: "desktop",
        seconds: 26,
        beats: [
          { at: 0, shot: "soru-yukle", step: 1, focus: ["soru-yukle.form"], zoom: 1.4, highlight: ["soru-yukle.file"] },
          { at: 3.4, cursor: "soru-yukle.upload", click: true, highlight: [] },
          { at: 3.7, shot: "soru-bulundu", step: 2, focus: "all" },
          { at: 4.6, highlight: ["soru-bulundu.page"] },
          { at: 8.6, shot: "soru-bilgi", step: 3, highlight: ["soru-bilgi.settings", "soru-bilgi.answers"] },
          { at: 10.0, focus: ["soru-bilgi.settings", "soru-bilgi.last"], zoom: 1.5 },
          { at: 14.2, step: 4, highlight: ["soru-bilgi.add"] },
          { at: 15.6, cursor: "soru-bilgi.add", click: true, highlight: [] },
          { at: 15.9, shot: "soru-eklendi", focus: ["soru-eklendi.done"], zoom: 1.8, highlight: ["soru-eklendi.done"] },
          { at: 18.6, shot: "soru-havuz", focus: "all", highlight: [] },
        ],
      },
    ],
  },
  {
    id: "havuzdan-sinav",
    title: "Havuzdan sınav hazırlamak",
    who: "Yönetici · Soru havuzu",
    steps: ["“Havuzdan sınav”: kimin için olduğunu seçip adı yazın.", "Sorulara tıklayarak ekleyin ya da “Otomatik seç”i kullanın.", "“Denemeyi oluştur”a basın; kitapçık, optik form ve cevap anahtarı hazır."],
    segments: [
      {
        device: "desktop",
        seconds: 20,
        beats: [
          { at: 0, shot: "sinav-bilgi", step: 1, focus: ["sinav-bilgi.meta"], zoom: 1.4, highlight: ["sinav-bilgi.forWhom", "sinav-bilgi.name"] },
          { at: 4.4, shot: "sinav-secildi", step: 2, focus: "all", highlight: ["sinav-secildi.chosen"] },
          { at: 9.0, step: 3, highlight: [] },
          { at: 10.0, cursor: "sinav-secildi.create", click: true },
          { at: 10.3, shot: "sinav-kitapcik" },
          { at: 11.4, highlight: ["sinav-kitapcik.print"] },
        ],
      },
    ],
  },
];
