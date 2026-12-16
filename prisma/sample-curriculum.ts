/**
 * Yerel demo ve video çekimi için örnek müfredat. Konu adları MEB programlarına benzer,
 * kazanım kodları ve açıklamaları temsilidir; resmî program yerine kullanılmamalıdır.
 */
import type { CurriculumRow } from "../src/modules/curriculum";

type Unit = [unit: string, topics: [topic: string, code: string, outcome: string, weeks: number][]];

function build(subject: string, grade: string, units: Unit[]): CurriculumRow[] {
  return units.flatMap(([unit, topics]) => topics.map(([topic, code, outcome, weeks]) => ({ subject, grade, unit, topic, code, outcome, weeks })));
}

export const SAMPLE_CURRICULUM: CurriculumRow[] = [
  ...build("Matematik", "8", [
    ["1. Ünite: Sayılar ve İşlemler", [
      ["Çarpanlar ve Katlar", "M.8.1.1", "Pozitif tam sayıların çarpanlarını bulur; EBOB ve EKOK ile ilgili problemleri çözer.", 3],
      ["Üslü İfadeler", "M.8.1.2", "Tam sayıların tam sayı kuvvetlerini hesaplar; çok büyük ve çok küçük sayıları bilimsel gösterimle ifade eder.", 3],
    ]],
    ["2. Ünite: Kareköklü İfadeler", [
      ["Kareköklü İfadeler", "M.8.1.3", "Tam kare sayılarla karekökleri ilişkilendirir; kareköklü ifadelerle dört işlem yapar.", 4],
    ]],
    ["3. Ünite: Veri İşleme ve Olasılık", [
      ["Veri Analizi", "M.8.4.1", "Veriyi uygun grafikle gösterir; grafikler arasında dönüşüm yapar ve yorumlar.", 2],
      ["Basit Olayların Olma Olasılığı", "M.8.5.1", "Bir olayın olası durumlarını belirler; eşit şanslı olayların olasılığını hesaplar.", 2],
    ]],
    ["4. Ünite: Cebir", [
      ["Cebirsel İfadeler ve Özdeşlikler", "M.8.2.1", "Cebirsel ifadelerle çarpma yapar; özdeşlikleri modellerle açıklar ve çarpanlara ayırır.", 3],
      ["Doğrusal Denklemler", "M.8.2.2", "Birinci dereceden bir bilinmeyenli denklemleri çözer; doğrusal ilişkileri grafikle gösterir.", 3],
      ["Eşitsizlikler", "M.8.2.3", "Birinci dereceden bir bilinmeyenli eşitsizlikleri çözer ve sayı doğrusunda gösterir.", 2],
    ]],
    ["5. Ünite: Geometri ve Ölçme", [
      ["Üçgenler", "M.8.3.1", "Üçgende kenarortay, açıortay ve yüksekliği inşa eder; Pisagor bağıntısını kullanır.", 3],
      ["Eşlik ve Benzerlik", "M.8.3.2", "Eş ve benzer şekillerin kenar ve açı ilişkilerini belirler.", 2],
      ["Dönüşüm Geometrisi", "M.8.3.3", "Öteleme ve yansıma dönüşümlerini uygular.", 2],
      ["Geometrik Cisimler", "M.8.3.4", "Dik prizma, silindir, piramit ve koninin yüzey alanı ve hacmini hesaplar.", 3],
    ]],
  ]),
  ...build("Türkçe", "8", [
    ["Anlam Bilgisi", [
      ["Sözcükte Anlam", "T.8.3.1", "Sözcüklerin gerçek, mecaz ve terim anlamlarını ayırt eder.", 2],
      ["Cümlede Anlam", "T.8.3.2", "Cümleler arası anlam ilişkilerini belirler; neden-sonuç ve amaç-sonuç ilişkilerini ayırt eder.", 2],
      ["Paragrafta Anlam", "T.8.3.3", "Paragrafın ana fikrini ve yardımcı fikirlerini belirler.", 3],
    ]],
    ["Dil Bilgisi", [
      ["Fiilimsiler", "T.8.3.4", "Fiilimsilerin cümledeki işlevlerini kavrar.", 2],
      ["Cümlenin Ögeleri", "T.8.3.5", "Cümlenin temel ve yardımcı ögelerini belirler.", 2],
      ["Fiillerde Çatı", "T.8.3.6", "Fiillerde çatı özelliklerinin anlama katkısını açıklar.", 2],
      ["Cümle Türleri", "T.8.3.7", "Cümleleri yapı ve anlamlarına göre sınıflandırır.", 2],
    ]],
    ["Yazım ve Noktalama", [
      ["Yazım Kuralları", "T.8.4.1", "Yazım kurallarını uygular.", 2],
      ["Noktalama İşaretleri", "T.8.4.2", "Noktalama işaretlerini işlevlerine uygun kullanır.", 2],
    ]],
    ["Metin Bilgisi", [
      ["Söz Sanatları", "T.8.3.8", "Metinde kullanılan söz sanatlarını belirler.", 1],
      ["Metin Türleri", "T.8.3.9", "Metin türlerini ayırt eder.", 2],
      ["Anlatım Bozuklukları", "T.8.4.3", "Anlatım bozukluğu olan cümleleri düzenler.", 2],
      ["Sözel Mantık ve Görsel Okuma", "T.8.3.10", "Grafik, tablo ve görsellerdeki bilgileri yorumlar; sözel mantık sorularını çözer.", 3],
    ]],
  ]),
  ...build("Fen Bilimleri", "8", [
    ["1. Ünite: Mevsimler ve İklim", [["Mevsimler ve İklim", "F.8.1.1", "Mevsimlerin oluşumunu Dünya'nın eksen eğikliği ile açıklar; iklim ve hava olaylarını ayırt eder.", 3]]],
    ["2. Ünite: DNA ve Genetik Kod", [["DNA ve Genetik Kod", "F.8.2.1", "DNA'nın yapısını ve kalıtımla ilişkisini açıklar; mutasyon ve modifikasyonu ayırt eder.", 4]]],
    ["3. Ünite: Basınç", [["Basınç", "F.8.3.1", "Katı, sıvı ve gaz basıncını etkileyen değişkenleri deneyerek keşfeder.", 3]]],
    ["4. Ünite: Madde ve Endüstri", [["Madde ve Endüstri", "F.8.4.1", "Periyodik sistemi, kimyasal tepkimeleri ve asit-bazları açıklar.", 5]]],
    ["5. Ünite: Basit Makineler", [["Basit Makineler", "F.8.5.1", "Basit makinelerin iş kolaylığını nasıl sağladığını açıklar.", 3]]],
    ["6. Ünite: Enerji Dönüşümleri ve Çevre Bilimi", [["Enerji Dönüşümleri ve Çevre Bilimi", "F.8.6.1", "Besin zinciri, fotosentez ve solunumdaki enerji dönüşümlerini açıklar.", 4]]],
    ["7. Ünite: Elektrik Yükleri ve Elektrik Enerjisi", [["Elektrik Yükleri ve Elektrik Enerjisi", "F.8.7.1", "Elektriklenme çeşitlerini ve elektrik enerjisinin dönüşümünü açıklar.", 3]]],
  ]),
  ...build("T.C. İnkılap Tarihi", "8", [
    ["1. Ünite", [["Bir Kahraman Doğuyor", "İTA.8.1.1", "Avrupa'daki gelişmeleri ve Mustafa Kemal'in çocukluk ve öğrenim hayatını açıklar.", 3]]],
    ["2. Ünite", [["Millî Uyanış: Bağımsızlık Yolunda Atılan Adımlar", "İTA.8.2.1", "Birinci Dünya Savaşı ve işgallere karşı millî uyanışı açıklar.", 4]]],
    ["3. Ünite", [["Millî Bir Destan: Ya İstiklal Ya Ölüm!", "İTA.8.3.1", "Kurtuluş Savaşı'ndaki cepheleri ve sonuçlarını açıklar.", 4]]],
    ["4. Ünite", [["Atatürkçülük ve Çağdaşlaşan Türkiye", "İTA.8.4.1", "Atatürk ilkelerini ve inkılapları açıklar.", 5]]],
    ["5. Ünite", [["Demokratikleşme Çabaları", "İTA.8.5.1", "Çok partili hayata geçiş denemelerini açıklar.", 2]]],
    ["6. Ünite", [["Atatürk Dönemi Türk Dış Politikası", "İTA.8.6.1", "Atatürk dönemi dış politikasının temel ilkelerini açıklar.", 2]]],
    ["7. Ünite", [["Atatürk'ün Ölümü ve Sonrası", "İTA.8.7.1", "Atatürk'ün ölümü sonrası gelişmeleri değerlendirir.", 2]]],
  ]),
  ...build("Fizik", "12", [
    ["Kuvvet ve Hareket", [
      ["Çembersel Hareket", "FİZ.12.1.1", "Düzgün çembersel hareketi ve merkezcil kuvveti açıklar.", 3],
      ["Basit Harmonik Hareket", "FİZ.12.1.2", "Basit harmonik hareketi yay ve sarkaç örnekleriyle açıklar.", 2],
    ]],
    ["Dalga Mekaniği", [["Dalga Mekaniği", "FİZ.12.2.1", "Dalgalarda kırınım, girişim ve Doppler olayını açıklar.", 3]]],
    ["Atom Fiziği ve Modern Fizik", [
      ["Atom Fiziğine Giriş ve Radyoaktivite", "FİZ.12.3.1", "Atom modellerini ve radyoaktif bozunmayı açıklar.", 3],
      ["Modern Fizik", "FİZ.12.4.1", "Özel görelilik, fotoelektrik ve Compton olaylarını açıklar.", 3],
      ["Modern Fiziğin Teknolojideki Uygulamaları", "FİZ.12.5.1", "Görüntüleme teknolojileri, yarı iletkenler ve süper iletkenleri açıklar.", 2],
    ]],
  ]),
  ...build("Matematik", "TYT", [
    ["Sayılar", [
      ["Temel Kavramlar", "TYT.M.1", "Sayı kümelerini ve temel işlem özelliklerini kullanır.", 2],
      ["Sayı Basamakları", "TYT.M.2", "Basamak değeri ve çözümleme problemlerini çözer.", 1],
      ["Bölme ve Bölünebilme", "TYT.M.3", "Bölünebilme kurallarını kullanır.", 1],
      ["EBOB - EKOK", "TYT.M.4", "EBOB ve EKOK problemlerini çözer.", 1],
      ["Rasyonel Sayılar", "TYT.M.5", "Rasyonel ve ondalık sayılarla işlem yapar.", 1],
      ["Basit Eşitsizlikler", "TYT.M.6", "Eşitsizlik özelliklerini kullanır.", 1],
      ["Mutlak Değer", "TYT.M.7", "Mutlak değerli ifadeleri çözer.", 1],
      ["Üslü Sayılar", "TYT.M.8", "Üslü sayılarla işlem yapar.", 1],
      ["Köklü Sayılar", "TYT.M.9", "Köklü sayılarla işlem yapar.", 1],
    ]],
    ["Cebir", [
      ["Çarpanlara Ayırma", "TYT.M.10", "Özdeşlikleri kullanarak çarpanlara ayırır.", 1],
      ["Oran - Orantı", "TYT.M.11", "Doğru ve ters orantı problemlerini çözer.", 1],
      ["Denklem Çözme", "TYT.M.12", "Birinci dereceden denklemleri çözer.", 1],
      ["Problemler", "TYT.M.13", "Sayı, kesir, yaş, işçi, hareket ve yüzde problemlerini çözer.", 4],
      ["Kümeler", "TYT.M.14", "Küme işlemlerini yapar.", 1],
      ["Fonksiyonlar", "TYT.M.15", "Fonksiyon kavramını ve grafiklerini yorumlar.", 2],
    ]],
    ["Veri ve Olasılık", [
      ["Permütasyon, Kombinasyon ve Olasılık", "TYT.M.16", "Sayma yöntemlerini ve olasılık hesabını kullanır.", 2],
      ["Veri ve İstatistik", "TYT.M.17", "Merkezî eğilim ve yayılım ölçülerini yorumlar.", 1],
    ]],
  ]),
  ...build("Türkçe", "TYT", [
    ["Anlam Bilgisi", [
      ["Sözcükte Anlam", "TYT.T.1", "Sözcüğün anlam özelliklerini ve anlam ilişkilerini belirler.", 2],
      ["Cümlede Anlam", "TYT.T.2", "Cümlenin anlamını ve cümleler arası ilişkileri yorumlar.", 2],
      ["Paragraf", "TYT.T.3", "Paragrafta ana düşünce, yardımcı düşünce ve yapıyı belirler.", 4],
    ]],
    ["Dil Bilgisi", [
      ["Ses Bilgisi", "TYT.T.4", "Ses olaylarını belirler.", 1],
      ["Sözcük Türleri", "TYT.T.5", "Sözcük türlerini ayırt eder.", 2],
      ["Cümlenin Ögeleri", "TYT.T.6", "Cümlenin ögelerini belirler.", 1],
      ["Cümle Türleri", "TYT.T.7", "Cümle türlerini ayırt eder.", 1],
      ["Anlatım Bozuklukları", "TYT.T.8", "Anlatım bozukluklarını belirler.", 1],
    ]],
    ["Yazım ve Noktalama", [
      ["Yazım Kuralları", "TYT.T.9", "Yazım kurallarını uygular.", 1],
      ["Noktalama İşaretleri", "TYT.T.10", "Noktalama işaretlerini doğru kullanır.", 1],
    ]],
  ]),
];

/**
 * Birimlere göre ek örnek müfredat: SAMPLE_CURRICULUM'un kapsamadığı ve örnek birimlerde dersi ya da planı olan
 * ders + düzeyler. Konu adları seed'deki yıllık planlarla aynıdır. Kodlar ve kazanımlar temsilidir.
 */
export const UNIT_CURRICULUM: Record<"lise" | "ortaokul" | "dahili" | "acik", CurriculumRow[]> = {
  lise: [
    ...build("Matematik", "9", [
      ["Mantık", [["Önermeler ve Bileşik Önermeler", "M.9.1.1", "Önermeyi, önermenin doğruluk değerini ve bileşik önermeleri açıklar.", 3]]],
      ["Kümeler", [["Kümelerde Temel Kavramlar", "M.9.2.1", "Kümeyi, alt kümeyi ve eşit kümeleri açıklar.", 2], ["Kümelerde İşlemler", "M.9.2.2", "Kümelerde birleşim, kesişim, fark ve tümleme işlemlerini yapar.", 2]]],
      ["Denklemler ve Eşitsizlikler", [
        ["Sayı Kümeleri", "M.9.3.1", "Sayı kümelerini ve aralarındaki ilişkileri açıklar.", 1],
        ["Birinci Dereceden Denklemler ve Eşitsizlikler", "M.9.3.2", "Birinci dereceden denklem ve eşitsizlikleri çözer.", 3],
        ["Mutlak Değer", "M.9.3.3", "Mutlak değerli denklem ve eşitsizlikleri çözer.", 2],
      ]],
      ["Üçgenler", [["Üçgende Açılar", "M.9.4.1", "Üçgenin iç ve dış açılarının özelliklerini kullanır.", 2], ["Dik Üçgen ve Pisagor Bağıntısı", "M.9.4.2", "Dik üçgende Pisagor bağıntısını kullanarak problem çözer.", 2]]],
      ["Veri", [["Merkezî Eğilim ve Yayılım Ölçüleri", "M.9.5.1", "Aritmetik ortalama, ortanca, tepe değer ve açıklığı hesaplar ve yorumlar.", 2]]],
    ]),
    ...build("Fizik", "9", [
      ["Fizik Bilimine Giriş", [["Fizik Bilimine Giriş", "FİZ.9.1.1", "Fiziğin alt alanlarını ve temel / türetilmiş büyüklükleri açıklar.", 2]]],
      ["Madde ve Özellikleri", [["Madde ve Özkütle", "FİZ.9.2.1", "Özkütleyi kütle ve hacimle ilişkilendirir.", 3]]],
      ["Hareket ve Kuvvet", [["Hareket", "FİZ.9.3.1", "Konum, yer değiştirme, sürat ve hız kavramlarını açıklar.", 3], ["Newton'ın Hareket Yasaları", "FİZ.9.3.2", "Kuvvet ile hareket arasındaki ilişkiyi açıklar.", 3]]],
      ["Enerji", [["İş, Güç ve Enerji", "FİZ.9.4.1", "İş, güç, kinetik ve potansiyel enerjiyi hesaplar.", 3]]],
      ["Isı ve Sıcaklık", [["Isı ve Sıcaklık", "FİZ.9.5.1", "Isı ile sıcaklık arasındaki farkı ve ısı alışverişini açıklar.", 3]]],
      ["Elektrostatik", [["Elektrik Yükleri", "FİZ.9.6.1", "Yüklü cisimler arasındaki etkileşimi ve elektriklenme çeşitlerini açıklar.", 2]]],
    ]),
    ...build("Biyoloji", "9", [
      ["Yaşam Bilimi Biyoloji", [
        ["Canlıların Ortak Özellikleri", "BİY.9.1.1", "Canlıların ortak özelliklerini açıklar.", 2],
        ["Canlıların Temel Bileşenleri", "BİY.9.1.2", "Su, mineral, karbonhidrat, yağ, protein ve nükleik asitlerin yapı ve görevlerini açıklar.", 4],
        ["Hücre", "BİY.9.1.3", "Hücre zarı, sitoplazma, organeller ve çekirdeğin yapı ve görevlerini açıklar.", 4],
      ]],
      ["Canlılar Dünyası", [["Canlıların Sınıflandırılması", "BİY.9.2.1", "Canlıların sınıflandırılmasında kullanılan ölçütleri ve kategorileri açıklar.", 3]]],
    ]),
    ...build("Bilişim Teknolojileri", "9", [
      ["Bilgisayar ve İşletim Sistemleri", [
        ["Bilgisayar sistemleri ve donanım", "BT.9.1.1", "Bilgisayarın temel donanım birimlerini ve görevlerini açıklar.", 2],
        ["İşletim sistemleri", "BT.9.1.2", "İşletim sisteminin görevlerini ve temel işlemlerini açıklar.", 1],
        ["Dosya yönetimi", "BT.9.1.3", "Dosya ve klasörleri düzenler.", 1],
      ]],
      ["Etik ve Güvenlik", [["Bilgi güvenliği ve dijital vatandaşlık", "BT.9.2.1", "Güçlü parola, kişisel veri ve dijital ayak izi konularında doğru davranışları açıklar.", 2]]],
      ["Ofis Yazılımları", [
        ["Kelime işlemci", "BT.9.3.1", "Kelime işlemciyle biçimlendirilmiş belge hazırlar.", 2],
        ["Hesap tablosu", "BT.9.3.2", "Hesap tablosunda formül ve işlevlerle hesap yapar.", 2],
        ["Sunu hazırlama", "BT.9.3.3", "Amaca uygun sunu hazırlar.", 1],
      ]],
      ["Problem Çözme ve Programlama", [
        ["Algoritma ve akış şeması", "BT.9.4.1", "Bir problemin çözümü için algoritma ve akış şeması oluşturur.", 3],
        ["Blok tabanlı programlama", "BT.9.4.2", "Blok tabanlı bir ortamda program yazar.", 3],
      ]],
    ]),
    ...build("Programlama", "10", [
      ["Programlamaya Giriş", [
        ["Programlama ortamının kurulumu", "PRG.10.1.1", "Programlama ortamını kurar ve ilk programını çalıştırır.", 1],
        ["Değişkenler ve veri türleri", "PRG.10.1.2", "Değişken tanımlar ve temel veri türlerini kullanır.", 2],
        ["Operatörler", "PRG.10.1.3", "Aritmetik, karşılaştırma ve mantık operatörlerini kullanır.", 2],
      ]],
      ["Kontrol Yapıları", [["Koşul yapıları", "PRG.10.2.1", "Koşul yapılarıyla karar veren programlar yazar.", 3], ["Döngüler", "PRG.10.2.2", "Döngülerle tekrar eden işlemleri yazar.", 3]]],
      ["Veri Yapıları ve Fonksiyonlar", [
        ["Diziler", "PRG.10.3.1", "Dizi / liste oluşturur, elemanlarına erişir ve dolaşır.", 3],
        ["Fonksiyonlar", "PRG.10.3.2", "Parametre alan ve değer döndüren fonksiyonlar yazar.", 3],
        ["Nesne tabanlı programlamaya giriş", "PRG.10.3.3", "Sınıf ve nesne kavramlarını açıklar.", 3],
        ["Hata ayıklama", "PRG.10.3.4", "Sözdizimi ve mantık hatalarını bulur ve düzeltir.", 2],
      ]],
    ]),
  ],
  ortaokul: [
    ...build("Fen Bilimleri", "7", [
      ["Güneş Sistemi ve Ötesi", [["Güneş Sistemi ve Ötesi", "F.7.1.1", "Güneş sistemindeki gezegenleri ve uzay araştırmalarını açıklar.", 3]]],
      ["Hücre ve Bölünmeler", [["Hücre ve Bölünmeler", "F.7.2.1", "Bitki ve hayvan hücresini karşılaştırır; mitoz ve mayozu açıklar.", 3]]],
      ["Kuvvet ve Enerji", [["Kuvvet ve Enerji", "F.7.3.1", "Kütle ile ağırlığı ayırt eder; iş ve enerji ilişkisini açıklar.", 4]]],
      ["Saf Madde ve Karışımlar", [["Saf Madde ve Karışımlar", "F.7.4.1", "Saf madde ve karışımları sınıflandırır; karışımları ayırma yöntemlerini açıklar.", 4]]],
      ["Işığın Madde ile Etkileşimi", [["Işığın Madde ile Etkileşimi", "F.7.5.1", "Işığın soğurulması, yansıması ve kırılmasını açıklar.", 3]]],
      ["Canlılarda Üreme, Büyüme ve Gelişme", [["Canlılarda Üreme, Büyüme ve Gelişme", "F.7.6.1", "Eşeyli ve eşeysiz üremeyi karşılaştırır.", 4]]],
      ["Elektrik Devreleri", [["Elektrik Devreleri", "F.7.7.1", "Seri ve paralel bağlı ampullerin parlaklığını karşılaştırır.", 3]]],
    ]),
    ...build("Matematik", "7", [
      ["Sayılar ve İşlemler", [
        ["Tam Sayılarla İşlemler", "M.7.1.1", "Tam sayılarla dört işlem yapar.", 3],
        ["Rasyonel Sayılar", "M.7.1.2", "Rasyonel sayıları sıralar ve rasyonel sayılarla işlem yapar.", 4],
      ]],
      ["Cebir", [
        ["Cebirsel İfadeler", "M.7.2.1", "Cebirsel ifadelerle toplama, çıkarma ve sayıyla çarpma yapar.", 2],
        ["Eşitlik ve Denklem", "M.7.2.2", "Birinci dereceden bir bilinmeyenli denklemleri çözer.", 3],
      ]],
      ["Oran, Orantı ve Yüzdeler", [["Oran ve Orantı", "M.7.3.1", "Doğru ve ters orantılı nicelikleri belirler.", 3], ["Yüzdeler", "M.7.3.2", "Yüzde hesaplamaları yapar.", 2]]],
      ["Geometri ve Ölçme", [
        ["Doğrular ve Açılar", "M.7.4.1", "Paralel iki doğrunun bir kesenle oluşturduğu açıları belirler.", 2],
        ["Çokgenler", "M.7.4.2", "Çokgenlerin iç ve dış açılarının ölçüleri toplamını hesaplar.", 2],
        ["Çember ve Daire", "M.7.4.3", "Çemberin uzunluğunu ve dairenin alanını hesaplar.", 3],
      ]],
      ["Veri İşleme", [["Veri Analizi", "M.7.5.1", "Ortalama, ortanca ve tepe değeri hesaplar ve yorumlar.", 2]]],
    ]),
  ],
  dahili: [
    ...build("Tecvid", "Seviye-2", [
      ["Giriş", [["Tecvidin tarifi, mevzuu ve gayesi", "TEC.2.1", "Tecvidin tanımını, konusunu ve amacını açıklar.", 1], ["Kıraat imamı ve râvîsi", "TEC.2.2", "Okunan kıraatin imamını ve râvîsini bilir.", 1]]],
      ["Medler", [
        ["Medd-i tabiî", "TEC.2.3", "Medd-i tabiîyi tanır ve bir elif miktarı uzatarak okur.", 1],
        ["Medd-i muttasıl", "TEC.2.4", "Medd-i muttasılı tanır ve uygun miktarda uzatarak okur.", 1],
        ["Medd-i munfasıl", "TEC.2.5", "Medd-i munfasılı tanır ve uygun miktarda uzatarak okur.", 1],
        ["Medd-i lâzım", "TEC.2.6", "Medd-i lâzımın çeşitlerini tanır.", 1],
        ["Medd-i ârız", "TEC.2.7", "Vakıf sebebiyle oluşan meddi tanır.", 1],
      ]],
      ["Tenvin ve Nûn-u Sâkin", [
        ["Tenvin ve nûn-u sâkin: ihfâ", "TEC.2.8", "İhfâ harflerini bilir ve ihfâ ile okur.", 1],
        ["İzhar", "TEC.2.9", "Halk harflerini bilir ve izhar ile okur.", 1],
        ["İklâb", "TEC.2.10", "Bâ harfinden önce tenvin ve nûn-u sâkini mîme çevirerek okur.", 1],
        ["İdğâm-ı mea'l-ğunne", "TEC.2.11", "Yenmû harflerinde ğunneli idğamı uygular.", 1],
        ["İdğâm-ı bilâ ğunne", "TEC.2.12", "Lâm ve râ harflerinde ğunnesiz idğamı uygular.", 1],
      ]],
      ["Diğer Kurallar", [
        ["İdğâm-ı misleyn ve mütecâniseyn", "TEC.2.13", "Aynı ve mahreci bir harflerin idğamını uygular.", 1],
        ["İdğâm-ı mütekâribeyn", "TEC.2.14", "Mahreçleri yakın harflerin idğamını uygular.", 1],
        ["İdğâm-ı şemsiyye ve izhar-ı kameriyye", "TEC.2.15", "Şemsî ve kamerî harfleri ayırt eder.", 1],
        ["Kalkale", "TEC.2.16", "Kalkale harflerini bilir ve sâkin olduklarında kalkale ile okur.", 1],
        ["Hükmü'r-râ", "TEC.2.17", "Râ harfinin kalın ve ince okunduğu yerleri ayırt eder.", 1],
        ["Lafzatullah, zamir ve sekte", "TEC.2.18", "Lafzatullahın okunuşunu, zamir ve sekteyi uygular.", 1],
      ]],
    ]),
    ...build("İlmihal", "Seviye-1", [
      ["İman", [["İmanın şartları", "İLM.1.1", "İmanın altı şartını sayar ve açıklar.", 2], ["İslam'ın şartları", "İLM.1.2", "İslam'ın beş şartını sayar.", 1]]],
      ["Temizlik", [
        ["Abdest", "İLM.1.3", "Abdestin farzlarını, sünnetlerini ve abdesti bozan durumları bilir.", 2],
        ["Gusül", "İLM.1.4", "Guslün farzlarını bilir.", 1],
        ["Teyemmüm", "İLM.1.5", "Teyemmümün farzlarını ve hangi durumlarda yapıldığını bilir.", 1],
      ]],
      ["Namaz", [
        ["Namazın farzları", "İLM.1.6", "Namazın dışındaki ve içindeki farzları sayar.", 2],
        ["Beş vakit namaz", "İLM.1.7", "Beş vakit namazın vakitlerini ve rekâtlarını bilir.", 2],
        ["Namazı bozan durumlar", "İLM.1.8", "Namazı bozan ve mekruh olan durumları ayırt eder.", 1],
      ]],
      ["Oruç", [["Oruç", "İLM.1.9", "Orucun farzlarını ve orucu bozan durumları bilir.", 1]]],
    ]),
    ...build("İslam Tarihi", "Seviye-1", [
      ["Peygamberimizin Hayatı", [
        ["Doğumu ve çocukluğu", "İT.1.1", "Hz. Muhammed'in doğumunu, ailesini ve çocukluğunu anlatır.", 2],
        ["Peygamberlik ve Mekke dönemi", "İT.1.2", "İlk vahyi ve Mekke dönemindeki tebliği anlatır.", 2],
        ["Hicret ve Medine dönemi", "İT.1.3", "Hicreti ve Medine'de kurulan toplumu anlatır.", 2],
        ["Gazveler ve Mekke'nin fethi", "İT.1.4", "Bedir, Uhud, Hendek savaşlarını ve Mekke'nin fethini sıralar.", 2],
      ]],
      ["Dört Halife Dönemi", [["Dört Halife Dönemi", "İT.1.5", "Dört halifeyi sırasıyla ve dönemlerinin önemli olaylarıyla tanır.", 2]]],
    ]),
    ...build("Kur'ân-ı Kerîm", "Seviye-1", [
      ["Elif-Bâ", [
        ["Harfler ve harekeler", "KK.1.1", "Harfleri tanır; üstün, esre ve ötreyi okur.", 3],
        ["Cezm ve şedde", "KK.1.2", "Cezimli ve şeddeli harfleri doğru okur.", 2],
        ["Uzatma harfleri", "KK.1.3", "Uzatma harflerini tanır ve uygun okur.", 2],
      ]],
      ["Kur'ân'ı Tanıyalım", [["Kur'ân'ın bölümleri", "KK.1.4", "Sure, âyet ve cüz kavramlarını açıklar.", 1], ["Kısa sureler", "KK.1.5", "Fâtiha ve kısa sureleri yüzünden doğru okur.", 4]]],
    ]),
  ],
  acik: [
    ...build("Matematik 3", "AÖL", [
      ["Sayma ve Olasılık", [["Sıralama ve Seçme", "AÖL.M3.1", "Permütasyon ve kombinasyonla sayma problemlerini çözer.", 3], ["Basit Olayların Olasılıkları", "AÖL.M3.2", "Eş olasılıklı olayların olasılığını hesaplar.", 2]]],
      ["Fonksiyonlar", [["Fonksiyonlar", "AÖL.M3.3", "Fonksiyonda değer bulur; bileşke ve ters fonksiyonu açıklar.", 3]]],
      ["Polinomlar", [["Polinomlar", "AÖL.M3.4", "Polinomlarda işlem yapar ve değer bulur.", 2]]],
      ["İkinci Dereceden Denklemler", [["İkinci Dereceden Denklemler", "AÖL.M3.5", "İkinci dereceden denklemleri çözer; kökler ile katsayılar arasındaki ilişkiyi kullanır.", 3]]],
    ]),
    ...build("Biyoloji 3", "AÖL", [
      ["Hücre Bölünmeleri", [["Mitoz ve Eşeysiz Üreme", "AÖL.B3.1", "Mitozun evrelerini ve eşeysiz üreme çeşitlerini açıklar.", 2], ["Mayoz ve Eşeyli Üreme", "AÖL.B3.2", "Mayozun önemini ve eşeyli üremeyi açıklar.", 2]]],
      ["Kalıtım", [["Kalıtımın Genel İlkeleri", "AÖL.B3.3", "Mendel ilkeleriyle tek karakter çaprazlamalarını çözer.", 3]]],
      ["Ekosistem Ekolojisi", [["Ekosistem Ekolojisi", "AÖL.B3.4", "Ekosistemde madde döngülerini ve enerji akışını açıklar.", 3]]],
    ]),
  ],
};
