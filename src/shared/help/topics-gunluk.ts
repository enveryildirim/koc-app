/**
 * Günlük işler ve sınavlar için sayfa yardımları: Özet, yoklama, sözlü ve yazılı, ödevler, denemeler.
 * Düğme, sekme ve alan adları ekrandaki yazılarla birebir aynıdır; ekranda değişen bir ad burada da güncellenmeli.
 */
import type { HelpTopic } from "./types";
import { HELP_VIDEOS } from "./videos";

export const TOPICS_GUNLUK: HelpTopic[] = [
  /* ------------------------------- Özet ------------------------------- */
  {
    paths: ["/kurum"],
    title: "Özet",
    purpose: "Günün derslerini ve yoklama durumunu, son denemeleri, önümüzdeki 7 günü ve dikkat isteyen öğrencileri tek ekranda gösterir.",
    tasks: [
      {
        title: "Kurulumu tamamlamak",
        steps: [
          "Yeni kurumda en üstte “Kurumunuzu kurun” listesi ve tamamlanan adım sayısı görünür.",
          "Sıradaki adımın düğmesine basarak o adımın sayfasına gidin; adım tamamlanınca kendiliğinden işaretlenir.",
          "Kurumunuzun kullanmadığı adımı “Atla” ile listeden çıkarın; “Geri al” ile geri getirebilirsiniz.",
          "Bütün adımlar tamamlanınca ya da atlanınca liste kaybolur.",
        ],
      },
      {
        title: "Bugünün yoklamasını almak",
        steps: [
          "“Bugünün dersleri” listesinde yoklaması bekleyen derse tıklayın.",
          "Açılan ekranda öğrencileri işaretleyip yoklamayı kaydedin.",
          "Bütün dersleri görmek için “Yoklama al” düğmesine basın.",
        ],
      },
      {
        title: "Dikkat isteyenleri incelemek",
        steps: [
          "“Dikkat isteyenler” bölümünde risk durumuna düşenleri ve en çok devamsızlık yapanları görün.",
          "Öğrencinin adına tıklayarak kendi sayfasını açın.",
          "“Yıllık plana göre geride” listesinden geride kalan dersin konu takibine geçin.",
        ],
      },
    ],
    faq: [
      {
        q: "Üstteki “Derse devam” ve “Ödev yapma” oranları hangi döneme ait?",
        a: "İkisi de son 30 günün kayıtlarından hesaplanır. Kutunun altında o dönemde gelinmeyen ders ve yapılmayan ödev sayısı yazar.",
      },
    ],
    related: [
      { href: "/kurum/yoklama", label: "Yoklama" },
      { href: "/kurum/denemeler", label: "Denemeler" },
      { href: "/kurum/takvim", label: "Takvim ve yıllık plan" },
      { href: "/kurum/analiz", label: "Raporlar" },
    ],
  },

  /* ------------------------------ Yoklama ----------------------------- */
  {
    paths: ["/kurum/yoklama", "/kurum/yoklama/al"],
    title: "Yoklama",
    purpose: "Seçilen günün programdaki derslerini listeler; her ders için yoklama alır, programda olmayan etüt veya özel dersi ekler.",
    tasks: [
      {
        title: "Programdaki dersin yoklamasını almak",
        steps: [
          "Tarihi oklarla ya da takvimden seçin; “Bugün” düğmesi bugüne döner.",
          "Listeden derse dokunun; bütün öğrenciler “Geldi” olarak açılır.",
          "Gelmeyenleri “Gelmedi”, “Geç kaldı” ya da “İzinli” olarak işaretleyin.",
          "Geç kalan öğrenci için biliyorsanız gecikme süresini dakika olarak girin.",
          "“Yoklamayı kaydet” düğmesine basın.",
        ],
      },
      {
        title: "Ek ders ya da etüt için yoklama almak",
        steps: [
          "“Ek ders ekle” düğmesine basın.",
          "“Sınıf”, “Öğretmen”, “Ders”, “Tür” ile başlangıç ve bitiş saatini seçin.",
          "“Oluştur ve yoklama al” düğmesine basın ve yoklamayı kaydedin.",
        ],
      },
      {
        title: "İşlenen konuyu işaretlemek",
        steps: [
          "Yoklama ekranındaki “Bu derste işlenen konu” bölümünde dersin yıllık planındaki sıradaki konular çıkar.",
          "Derste işlediğiniz konunun kutucuğunu işaretleyin; işaret hemen kaydedilir.",
          "Başka bir konu işlendiyse “+ Başka konu işlendi” bağlantısına basıp konuyu yazın. Planda varsa listeden seçin; yoksa “Ekle” ile plan dışı konu olarak kaydedin.",
        ],
      },
    ],
    faq: [
      {
        q: "Alınmış bir yoklamayı düzeltebilir miyim?",
        a: "Evet. Derse yeniden dokunun, değişikliği yapıp “Yoklamayı kaydet” düğmesine basın.",
      },
      {
        q: "Bazı dersler neden “Tatil” görünüyor?",
        a: "O gün takvimde kurum geneli ya da o sınıf için tatil kayıtlıdır. Bu dersler alınması gereken yoklama sayısına katılmaz.",
      },
      {
        q: "Öğretmenler yoklamayı nereden alır?",
        a: "Öğretmenler kendi derslerinin yoklamasını öğretmen ekranından alır. Burada da aynı kayıtlar görünür.",
      },
    ],
    related: [
      { href: "/kurum/raporlar", label: "Devamsızlık raporları" },
      { href: "/kurum/ders-programi", label: "Ders programı" },
      { href: "/kurum/takvim", label: "Takvim ve yıllık plan" },
    ],
  },

  /* -------------------------- Sözlü ve yazılı ------------------------- */
  {
    paths: ["/kurum/degerlendirme"],
    title: "Sözlü ve yazılı",
    purpose: "Sözlü, yazılı ve uygulama değerlendirmelerini listeler; yeni değerlendirme bir ders ve bir puan cetveliyle başlatılır.",
    video: HELP_VIDEOS.grades,
    tasks: [
      {
        title: "Yeni değerlendirme başlatmak",
        steps: [
          "“Yeni değerlendirme” düğmesine basın.",
          "“Ders”, “Tür” ve “Puan cetveli” seçin; gerekirse “Tarih” ve “Başlık” girin.",
          "“Başlat ve puan gir” düğmesine basın; puan giriş ekranı açılır.",
        ],
      },
      {
        title: "Bir sınıfın değerlendirmelerini görmek",
        steps: [
          "“Sınıf” listesinden sınıfı seçip “Göster” düğmesine basın.",
          "Sonucunu görmek istediğiniz değerlendirmeye tıklayın.",
          "Bütün sınıflara dönmek için “Filtreyi temizle” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "“Puan cetveli gerekli” uyarısı çıkıyor, ne yapmalıyım?",
        a: "Değerlendirme başlatmak için en az bir puan cetveli olmalı. “Puan cetvellerini aç” düğmesine basıp yeni bir cetvel oluşturun.",
      },
      {
        q: "“Uç değerleri ayır” ne işe yarar?",
        a: "Grubun genelinden belirgin şekilde ayrılan puanlar ortalamaya katılmaz. Öğrenciler silinmez, listede işaretli kalır.",
      },
    ],
    related: [
      { href: "/kurum/puan-cetvelleri", label: "Puan cetvelleri" },
      { href: "/kurum/dersler", label: "Dersler" },
    ],
  },

  {
    paths: ["/kurum/degerlendirme/yazili-aktarim"],
    title: "Yazılı sonuç aktarımı",
    purpose: "Dışarıda yapılan bir yazılının (ör. Türkiye geneli tahriri imtihan) puanlarını Excel'den aktarır; derste yeni bir yazılı değerlendirme açılır.",
    tasks: [
      {
        title: "Sonuçları aktarmak",
        steps: [
          "“Ders” seçip “Seç” düğmesine basın, sonra “Excel şablonunu indir” ile grubun listesini alın.",
          "Şablonda Puan sütununu doldurun; gelmeyen öğrenci için “G” yazın.",
          "Başlık, imtihan tarihi ve en yüksek puanı girin, dosyayı seçip “Önizle”ye basın.",
          "Özeti kontrol edip “Aktarımı onayla” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Aynı dosyayı iki kez aktarırsam?",
        a: "Aynı ders, tarih ve başlıkla yazılı varsa aktarım yapılmaz. Yeniden aktarmak için önce var olan yazılıyı silin.",
      },
      {
        q: "Puanlar yüzdeye nasıl çevrilir?",
        a: "Puan, girdiğiniz en yüksek puana bölünür. Ör. 200 üzerinden 150, yüzde 75 sayılır.",
      },
    ],
    related: [{ href: "/kurum/degerlendirme", label: "Sözlü ve yazılı" }],
  },

  {
    paths: ["/kurum/degerlendirme/[id]"],
    title: "Değerlendirme",
    purpose: "Bir değerlendirmenin öğrenci ve kriter bazında puan tablosunu gösterir; puanlar buradan girilir ya da düzeltilir.",
    video: HELP_VIDEOS.grades,
    tasks: [
      {
        title: "Puan girmek",
        steps: [
          "“Puan gir” düğmesine basın; puanı girilmemiş ilk öğrenci açılır.",
          "Her kriter için hızlı düğmelerden birini seçin ya da sayıyı yazın.",
          "“Kaydet ve sonraki” düğmesine basın; sıradaki öğrenci kendiliğinden açılır.",
          "Gelmeyen öğrenci için “Gelmedi” düğmesine basın.",
        ],
      },
      {
        title: "Kâğıtla puanlamak",
        steps: [
          "“Kâğıt” menüsünden “Kâğıt form”u seçip sınıf listesini yazdırın, derste doldurun.",
          "Puanları sonra “Puan gir” ekranından girin ya da “Kâğıt” menüsündeki “Formu okut” ile fotoğraftan okutun.",
        ],
      },
    ],
    faq: [
      {
        q: "Yanlış girilen puanı nasıl düzeltirim?",
        a: "“Puan gir” ekranında öğrenciye dokunup yeni puanı kaydedin. Puanı tamamen kaldırmak için “Puanı sil” düğmesini kullanın.",
      },
      {
        q: "Değerlendirmeyi nasıl silerim?",
        a: "Başlıktaki “…” (Diğer işlemler) menüsünden silebilirsiniz. Girilmiş bütün puanlar da silinir.",
      },
    ],
    related: [{ href: "/kurum/degerlendirme", label: "Sözlü ve yazılı" }],
  },

  {
    paths: ["/kurum/degerlendirme/[id]/form"],
    title: "Kâğıt puan cetveli",
    purpose: "Sınıf listesi ve kriterlerden oluşan boş puan cetvelini yazdırır; derste elle doldurulur.",
    tasks: [
      {
        title: "Cetveli yazdırıp doldurmak",
        steps: [
          "“Yazdır” düğmesine basın.",
          "Derste her öğrencinin kriter puanlarını yazın; gelmeyenin satırına “G” yazın.",
          "Doldurduğunuz puanları değerlendirme sayfasındaki “Puan gir” ekranından girin.",
        ],
      },
      {
        title: "Fotoğraftan okutulacak cetvel hazırlamak",
        steps: [
          "“Okutulabilir cetvel” düğmesine basın ve açılan cetveli yazdırın.",
          "Doldurduktan sonra değerlendirme sayfasında “Kâğıt” menüsünden “Formu okut”u seçip fotoğrafını yükleyin.",
        ],
      },
    ],
    related: [{ href: "/kurum/degerlendirme", label: "Sözlü ve yazılı" }],
  },

  {
    paths: ["/kurum/degerlendirme/[id]/okut"],
    title: "Formu okut",
    purpose: "Doldurulmuş okutulabilir puan cetvelinin fotoğrafından puanları okur; kontrol ettiğiniz satırları kaydeder.",
    tasks: [
      {
        title: "Cetveli fotoğraftan okutmak",
        steps: [
          "Sayfayı düz bir zemine koyun ve dört köşesi görünecek şekilde çekin.",
          "“Fotoğraf çek” ya da “Fotoğraf seç” düğmesiyle fotoğrafı yükleyin.",
          "“Puanları kontrol et” bölümünde sarı kutuları kâğıtla karşılaştırıp düzeltin.",
          "Doğru satırları işaretleyip “Seçilen puanları kaydet” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Okutulacak cetveli nereden alırım?",
        a: "“Okutulabilir cetvel” düğmesi okumaya uygun cetveli açar. Düz kâğıt puan cetveli bu ekranda okunmaz.",
      },
      {
        q: "Puanı önceden girilmiş öğrenciler ne olur?",
        a: "Kayıtlı puanlar ve notlar korunur; bu satırlarda “Puan kayıtlı” yazar ve yeniden kaydedilmez.",
      },
      {
        q: "Fotoğraf bir yere gönderiliyor mu?",
        a: "Hayır. Fotoğraf tarayıcıda işlenir; yalnızca kaydettiğiniz puanlar sisteme yazılır.",
      },
    ],
    related: [{ href: "/kurum/degerlendirme", label: "Sözlü ve yazılı" }],
  },

  {
    paths: ["/kurum/puan-cetvelleri"],
    title: "Puan cetvelleri",
    purpose: "Sözlü, yazılı ve uygulama değerlendirmelerinde kullanılan kriterleri ve her kriterin en yüksek puanını tanımlar.",
    tasks: [
      {
        title: "Yeni cetvel oluşturmak",
        steps: [
          "“+ Yeni cetvel” düğmesine basın ve “Cetvel adı” yazın.",
          "Gerekirse “Önerildiği ders türü” seçin.",
          "Her kriterin adını ve en yüksek puanını yazın; satır eklemek için “+ Kriter” düğmesine basın.",
          "“Kaydet” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Cetveli değiştirirsem ya da silersem eski değerlendirmeler etkilenir mi?",
        a: "Hayır. Değerlendirme başlatılırken cetvelin kriterleri değerlendirmeye kopyalanır; değişiklik yalnızca yeni değerlendirmelerde geçerli olur.",
      },
    ],
    related: [{ href: "/kurum/degerlendirme", label: "Sözlü ve yazılı" }],
  },

  /* ------------------------------ Ödevler ----------------------------- */
  {
    paths: ["/kurum/odevler"],
    title: "Ödev takibi",
    purpose: "Sınıfa ya da seçilen öğrencilere ödev verir ve her ödevin öğrencilerce yapılma durumunu özet çubuklarla gösterir.",
    video: HELP_VIDEOS.homework,
    tasks: [
      {
        title: "Ödev vermek",
        steps: [
          "“+ Ödev ver” düğmesine basın.",
          "“Sınıf” ve “Ders” seçin, “Başlık” ve “Teslim tarihi” girin; isterseniz “Açıklama” yazın. Derse bağlı olmayan işte “Ders yok”u seçin.",
          "Afiş tasarımı ya da konu araştırması gibi öğrenciye özel bir iş için “Kime”den “Seçtiğim öğrenciler”i seçip öğrencileri işaretleyin.",
          "Birkaç adımlı işte “Yapılacaklar”a her satıra bir madde yazın.",
          "“Ödevi ver” düğmesine basın; ödev seçilenlere “Bekliyor” durumuyla atanır.",
        ],
      },
      {
        title: "Ödevleri süzmek",
        steps: [
          "Listenin üstündeki “Sınıf” ve “Ders” seçimleriyle ödevleri daraltın.",
          "Öğrenci durumlarını görmek ve işaretlemek için ödevin başlığına tıklayın.",
        ],
      },
    ],
    faq: [
      {
        q: "“Ortalama yapma oranı” nasıl hesaplanır?",
        a: "Durumu girilen öğrenciler içinde “Yaptı” olanların oranıdır. “Bekliyor” durumundakiler orana katılmaz.",
      },
    ],
    related: [
      { href: "/kurum/odevler/rapor", label: "Öğrenci bazında rapor" },
      { href: "/kurum/odevler/ders-raporu", label: "Sınıf ve ders bazında" },
    ],
  },

  {
    paths: ["/kurum/ezber"],
    title: "Ezber çizelgesi",
    purpose: "Grubun ezber parçalarını ve her öğrencinin parçayı verip vermediğini tek tabloda gösterir; teslimi geçmiş, verilmemiş parça gecikmiş sayılır.",
    video: HELP_VIDEOS.memorization,
    tasks: [
      {
        title: "Ezber parçası eklemek",
        steps: [
          "Üstten grubu seçin ve “+ Parça ekle” düğmesine basın.",
          "“Ders” seçin; isterseniz “Plan konusu”ndan seçin, parça adı ve teslim günü kendiliğinden dolar.",
          "“Parçayı ekle” düğmesine basın; parça gruptaki bütün öğrencilere “Dinlenmedi” durumuyla atanır.",
        ],
      },
      {
        title: "Dinleyip işaretlemek",
        steps: [
          "Öğrencinin satırında parçanın hücresine tıklayın: her tıklama sırayla “Verdi”, “Eksik”, “Veremedi”, “Dinlenmedi” yapar.",
          "Değişiklik anında kaydedilir. Not eklemek için sütun başlığındaki parça adına tıklayın.",
        ],
      },
    ],
    faq: [
      {
        q: "Geciken parça nedir, gecikme ne zaman kalkar?",
        a: "Teslim günü geçtiği hâlde “Eksik” ya da “Veremedi” olan parça gecikmiştir ve kırmızı çerçeveyle görünür. Öğrenci sonradan verince “Verdi” işaretleyin; gecikme kalkar, veliye de “Verdi” görünür.",
      },
      {
        q: "Ezber parçaları ödev oranına katılır mı?",
        a: "Evet. Ezber parçası “Ezber” türünde bir ödevdir; ödev listesinde ve raporlarında da yer alır.",
      },
    ],
    related: [
      { href: "/kurum/odevler", label: "Ödevler" },
      { href: "/kurum/takvim/plan", label: "Haftalık plan" },
    ],
  },

  {
    paths: ["/kurum/odevler/[id]"],
    title: "Ödev",
    purpose: "Bir ödevin ayrıntılarını gösterir; her öğrencinin ödevi yapıp yapmadığı buradan işaretlenir.",
    video: HELP_VIDEOS.homework,
    tasks: [
      {
        title: "Öğrenci durumlarını işaretlemek",
        steps: [
          "Her öğrenci için “Yaptı”, “Eksik”, “Yapmadı” ya da “Bekliyor” düğmesine basın.",
          "Kontrol bekleyenleri süzüp seçtiğiniz öğrencileri birlikte “Yaptı” işaretleyebilirsiniz.",
          "Gerekirse “Not ekle…” alanına kısa bir not yazın.",
          "Herkes yaptıysa “✓ Tümünü “Yaptı” işaretle” düğmesini kullanın; “Sıfırla” herkesi “Bekliyor” yapar.",
        ],
      },
      {
        title: "İşi sonraki haftaya devam ettirmek",
        steps: [
          "Yapılacaklar listesi varsa her öğrencinin bitirdiği maddeleri işaretleyin ve bu haftanın durumunu verin.",
          "“Tarih ver” düğmesine basıp “Haftaya”, “2 hafta sonra” ya da “Tarih seç”i seçin.",
          "Devam edecek öğrencileri gözden geçirin; isterseniz yeni madde yazıp “Devam ettir” düğmesine basın.",
          "Önceki haftalar “Kontroller” bölümünde durur; ödev listesinde iş son tarihiyle tek satır görünür.",
        ],
      },
      {
        title: "Ödevi düzenlemek ya da silmek",
        steps: [
          "“Düzenle” düğmesine basın, bilgileri değiştirip “Değişiklikleri kaydet” düğmesine basın.",
          "Ödevi kaldırmak için “Sil” düğmesine basın; bütün öğrenci durumları da silinir.",
        ],
      },
    ],
    faq: [
      {
        q: "İşaretlemeden sonra kaydetmem gerekiyor mu?",
        a: "Hayır. Her değişiklik anında kaydedilir; satırın yanında “Kaydedildi ✓” yazar.",
      },
      {
        q: "İş bitmedi ama bu haftanın payı yapıldı; ne işaretlemeliyim?",
        a: "“Yaptı” işaretleyip devam ettirin. Her hafta kendi durumuyla sayılır; yapma oranı düşmez.",
      },
    ],
    related: [{ href: "/kurum/odevler", label: "Ödevler" }],
  },

  {
    paths: ["/kurum/odevler/rapor", "/kurum/odevler/ders-raporu"],
    title: "Ödev takibi",
    purpose: "Ödev yapma oranını öğrenci bazında ya da sınıf ve ders bazında, en düşük oran üstte olacak şekilde raporlar.",
    tasks: [
      {
        title: "Ödev yapmayan öğrencileri bulmak",
        steps: [
          "“Öğrenci bazında rapor” sekmesini açın.",
          "“Sınıf” seçin; “Sıralama” varsayılan olarak yapma oranı düşükten yükseğe gelir.",
          "Listeyi “Excel'e aktar” ile indirin ya da “Yazdır” düğmesiyle yazdırın.",
        ],
      },
      {
        title: "Sınıf ve derse göre karşılaştırmak",
        steps: [
          "“Sınıf ve ders bazında” sekmesini açın; son 60 günde teslimi geçmiş ödevler listelenir.",
          "“İşaretlenmedi” sütununda öğretmenin durum girmediği öğrenci sayısını kontrol edin.",
        ],
      },
    ],
    faq: [
      {
        q: "Yapma oranı nasıl hesaplanır?",
        a: "Yaptı / (Yaptı + Eksik + Yapmadı). “Bekliyor” ya da işaretlenmemiş durumlar orana katılmaz.",
      },
    ],
    related: [{ href: "/kurum/odevler", label: "Ödevler" }],
  },

  /* ----------------------------- Denemeler ---------------------------- */
  {
    paths: ["/kurum/denemeler"],
    title: "Denemeler",
    purpose: "Kurumdaki deneme, sınav ve çalışma kağıtlarını eğitim yılına göre listeler; katılımı, ortalama neti ve anahtar durumunu gösterir.",
    video: HELP_VIDEOS.examResults,
    tasks: [
      {
        title: "Yeni deneme oluşturmak",
        steps: [
          "“Yeni deneme” düğmesine basın.",
          "Elinizdeki denemeyi kaydetmek için “Hazır deneme kaydet”, soruları havuzdan seçmek için “Soru havuzundan oluştur” seçin.",
        ],
      },
      {
        title: "Eski bir denemeyi bulmak",
        steps: [
          "Üstteki eğitim yılı düğmelerinden yılı ya da “Tüm yıllar” seçin.",
          "Adını aramaya yazın ya da “Sonuç bekleniyor”, “Puanlandı”, “Arşiv” süzgecini seçin.",
          "Denemenin adına tıklayarak sonuçlarını ve analizini açın.",
        ],
      },
    ],
    faq: [
      {
        q: "“Anahtar” sütununda “Eksik” ne demek?",
        a: "Cevap anahtarı bütün sorular için girilmemiş. Anahtar tamamlanınca sonuçlar kendiliğinden yeniden hesaplanır.",
      },
      {
        q: "Birden fazla denemeyi birlikte nasıl değerlendiririm?",
        a: "Aynı türde sonucu girilmiş en az iki deneme olunca listenin üstünde “Denemeleri birlikte değerlendir →” bağlantısı çıkar.",
      },
    ],
    related: [
      { href: "/kurum/soru-havuzu", label: "Soru havuzu" },
      { href: "/kurum/analiz", label: "Raporlar" },
    ],
  },

  {
    paths: ["/kurum/denemeler/yeni"],
    title: "Yeni deneme",
    purpose: "Hazır bir denemeyi kaydetmeyi ya da soru havuzundan yeni deneme kurmayı seçtirir.",
    video: HELP_VIDEOS.examResults,
    tasks: [
      {
        title: "Hazır denemeyi kaydetmek",
        steps: [
          "“Hazır deneme kaydet” seçeneğine basın.",
          "“Sınav adı”, “Tür”, “Tarih” ve “Kitapçık” sayısını seçin.",
          "Öğretmenin kendi sınavıysa “Ders” listesinden dersi seçin; değilse “Kurum denemesi” kalsın.",
          "“Oluştur ve cevap anahtarını gir” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Bölümler ve soru sayıları nereden geliyor?",
        a: "LGS, TYT ve AYT için bölümler türden gelir; “Serbest” türde siz belirlersiniz. Bölümleri sonraki adımda, cevap anahtarı ekranında değiştirebilirsiniz.",
      },
      {
        q: "“Okuyucu (FMT) biçimi” nedir?",
        a: "Optik okuyucu dosyasının sütun düzenidir. Daha önce biçimi kaydedilmiş bir sınavı seçerek aynı biçimi kopyalayabilirsiniz.",
      },
    ],
    related: [{ href: "/kurum/denemeler/havuzdan", label: "Soru havuzundan oluştur" }],
  },

  {
    paths: ["/kurum/denemeler/kisisel"],
    title: "Dönem derslerinden deneme hazırla",
    purpose: "Tek denemede her öğrenciye kendi dönem derslerinden kitapçık hazırlar. Hazırlık taslak olarak kaydedilir.",
    video: HELP_VIDEOS.periodExam,
    tasks: [{
      title: "Kitapçıkları oluşturmak",
      steps: [
        "Kayıt dönemini, deneme adını ve katılımcıları seçin. Tek öğrenciyle başlamak için öğrenci profilindeki kısayolu kullanın.",
        "Soldan dersleri kapsama alın. Ortadaki havuzda arayın, konuya ve kullanıma göre süzün, “Seç” ile ekleyin.",
        "Sağdaki basım sırasında soruları ↑ ↓ ile sıralayın. Ara vermek için “Taslağı kaydet”e basın, taslağa Denemeler listesinden dönün.",
        "“Kitapçıkları önizle” ile oluşacak kitapçık, eksik set ve kapsam dışı öğrenci sayılarını kontrol edin. Ardından denemeyi oluşturun.",
      ],
    }, {
      title: "Havuzda olmayan soruyu eklemek",
      steps: [
        "“Havuza soru ekle” düğmesine basın. Taslak kaydedilir ve açık ders seçili gelir.",
        "Soruyu yazıp “Kaydet ve denemeye dön” düğmesine basın. Seçimleriniz ve süzgeçleriniz yerinde olur.",
      ],
    }],
    faq: [{
      q: "Oluşturduğum denemenin sorularını değiştirebilir miyim?",
      a: "Kitapçıklar oluştuktan sonra sorular ve sıra sabittir. Deneme ayrıntısındaki ⋯ menüsünden adı ve tarihi düzeltebilir, “Yeni deneme olarak kopyala” ile değişikliği yeni taslakta yapabilir ya da denemeyi arşivleyebilirsiniz.",
    }],
    related: [{ href: "/kurum/ogrenciler/donem-dersleri", label: "Dönemlik ders aktarımı" }],
  },

  {
    paths: ["/kurum/denemeler/havuzdan"],
    title: "Havuzdan sınav / çalışma kağıdı",
    purpose: "Soru havuzundan soru seçerek deneme ya da çalışma kağıdı kurar; cevap anahtarı ve konular kendiliğinden dolar.",
    video: HELP_VIDEOS.poolExam,
    tasks: [
      {
        title: "Havuzdan deneme kurmak",
        steps: [
          "“Ne hazırlıyorsunuz?” ve “Kimin için?” seçin, adı, türü ve tarihi girin.",
          "“Soru havuzu” bölümünde ders, düzey, konu ve zorlukla süzüp soruları “+ Ekle” ile ekleyin.",
          "Soruyu büyük okumak için üstüne tıklayın; açılan panelde “Önceki” / “Sonraki” ile gezip oradan da ekleyebilirsiniz.",
          "İsterseniz “Otomatik seç” ile zorluğa ya da konulara göre soru sayısı yazıp ekletin.",
          "“Önizle” ile kontrol edip “Denemeyi oluştur” düğmesine basın.",
        ],
      },
      {
        title: "Çalışma kağıdı hazırlamak",
        steps: [
          "“Ne hazırlıyorsunuz?” alanında “Çalışma kağıdı (puanlanmaz, yalnızca yazdırılır)” seçin.",
          "Soruları seçip “Çalışma kağıdını oluştur” düğmesine basın.",
          "“Kitapçığı aç” ile kağıdı yazdırın.",
        ],
      },
    ],
    faq: [
      {
        q: "Bölüm ne demek?",
        a: "Bölüm, sınavdaki ayrı testtir (ör. Türkçe, Matematik); kitapçıkta kendi başlığıyla basılır, neti ayrı hesaplanır. Konular bölüm değildir.",
      },
      {
        q: "Sonucu girilmiş denemenin sorularını değiştirebilir miyim?",
        a: "Hayır. “Soruları düzenle” yalnızca sonucu girilmemiş, havuzdan kurulmuş denemelerde görünür.",
      },
    ],
    related: [
      { href: "/kurum/soru-havuzu", label: "Soru havuzu" },
      { href: "/kurum/denemeler", label: "Denemeler" },
    ],
  },

  {
    paths: ["/kurum/denemeler/[id]"],
    title: "Deneme",
    purpose: "Bir denemenin cevap anahtarını, sonuç girişini, sıralı sonuçlarını ve konu, soru, sınıf analizlerini sekmelerle bir arada toplar.",
    video: HELP_VIDEOS.examResults,
    tasks: [
      {
        title: "Cevap anahtarını girmek",
        steps: [
          "“Hazırlık” bölümünde “Cevap anahtarı” sekmesini açın.",
          "Her bölümün anahtarını yazın ya da yayıncının anahtarından kopyalayıp yapıştırın.",
          "Konu analizi için “Konular, kazanımlar ve bilişsel düzey” alanına “1-4: Üslü ifadeler” gibi satırlar yazın.",
          "“Kaydet” düğmesine basın.",
        ],
      },
      {
        title: "Sonuçları girmek",
        steps: [
          "“Sonuç gir” bölümünde “Optik form tara” ya da “Okuyucu dosyası yükle” sekmesini açın.",
          "“Kamerayla okut”u açın ve dört siyah kareyi kadraja alın. Köşeler yeşil olunca telefonu sabit tutun; fotoğraf kendiliğinden çekilir. Öğrencinin adını görünce sıradaki kâğıda geçin.",
          "Kamera oturumunun sonunda “Bitir ve incele” ile listeye dönün. Formu okunmayan öğrenciler “Eksik” altında yazar. Fotoğrafınız hazırsa “Dosya yükle”yi de kullanabilirsiniz.",
          "Kontrol gereken formu açın. Fotoğrafta vurgulanan silik şıkkın gerçekten işaretlenip işaretlenmediğini doğrulayın. Gerekirse öğrenci numarasını düzeltin.",
          "Kayda hazır formları kaydedin. Kaydetmeden sayfadan çıkarsanız okutulan formlar silinir. Okuyucu dosyalarını “TXT / DAT dosyası seç” üzerinden yükleyip kaydedebilirsiniz.",
        ],
      },
      {
        title: "Sonuçları incelemek",
        steps: [
          "“Sonuçlar” bölümündeki “Sıralı sonuç listesi” sekmesinde sınıf seçerek listeyi daraltın.",
          "Öğrencinin adına tıklayıp karnesini açın ya da “Tüm karneleri yazdır” düğmesine basın.",
          "“Analiz” bölümünde “Konu analizi”, “Soru analizi”, “Sınıf ortalamaları” ve “Plan uyumu” sekmelerine bakın.",
        ],
      },
    ],
    faq: [
      {
        q: "Net nasıl hesaplanır?",
        a: "Net = doğru sayısı − yanlış sayısı / N; N başlıkta “… yanlış 1 doğruyu götürür” diye yazar. Boş bırakılan sorular neti etkilemez.",
      },
      {
        q: "Sonuçlar girildikten sonra anahtarı değiştirirsem ne olur?",
        a: "Kaydedince bütün sonuçlar ve puanlar yeni anahtarla yeniden hesaplanır. Sonuç girildikten sonra bölüm ve soru sayısı değiştirilemez.",
      },
      {
        q: "Aynı öğrencinin formu iki kez okutulursa ne olur?",
        a: "Cevaplar aynıysa form listeye ikinci kez eklenmez, “Zaten okutuldu” yazar. Cevaplar farklıysa iki okuma tek satırda durur; doğru olanın yanındaki “Bunu kullan”a basın. Öğrencinin kayıtlı sonucu varsa optik incelemesinde hangi sonucu kullanacağınızı seçersiniz.",
      },
    ],
    related: [
      { href: "/kurum/denemeler", label: "Denemeler" },
      { href: "/kurum/analiz", label: "Raporlar" },
    ],
  },

  {
    paths: ["/kurum/denemeler/[id]/form"],
    title: "Optik form",
    purpose: "Denemeye özel optik formu sınav koduyla yazdırır. Kişisel formda öğrencinin adı, numarası ve profil bağlantısı da basılır.",
    tasks: [
      {
        title: "Genel formu yazdırmak",
        steps: [
          "Formda öğrenci numarası alanı olsun mu, “Var” ya da “Yok” ile seçin.",
          "“Yazdır” düğmesine basın; A4, kenar boşluğu “yok” ve ölçek %100 seçin.",
          "Gerekli sayıda fotokopi çekin.",
        ],
      },
      {
        title: "Kişisel formları yazdırmak",
        steps: [
          "Deneme sayfasında “Optik form tara” sekmesinde “Optik form yazdır” bölümünü açın, “Öğrenciye özel formlar” satırında “Sınıf sınıf yazdır”a basın.",
          "Üstten sınıfı seçin; sınıftaki her öğrenci için bir sayfa hazırlanır.",
          "“… formu yazdır” düğmesine basın; bu formları fotokopiyle çoğaltmayın.",
        ],
      },
    ],
    faq: [
      {
        q: "Bölüm ya da kitapçık sayısını değiştirdim, eski formlar geçerli mi?",
        a: "Hayır. Bölüm yapısı ya da kitapçık sayısı değişirse formu yeniden yazdırın.",
      },
      {
        q: "Sınav kodu uyuşmuyor uyarısı neden çıkar?",
        a: "Yeni baskıdaki sınav kodu denemeye ve soru düzenine bağlanır. Doğru sınavı açın ya da güncel formu yazdırın. Eski kodsuz baskılarda sınavı formun başlığından kontrol edin.",
      },
    ],
  },

  {
    paths: ["/kurum/denemeler/[id]/kitapcik", "/kurum/denemeler/[id]/kitapcik/sinif"],
    title: "Soru kitapçığı",
    purpose: "Havuzdan kurulan denemenin kitapçığını, öğretmen nüshasını, optik formunu, cevap anahtarını ve çözümlerini sayfa sayfa önizler; tekli, toplu ya da sınıfa özel yazdırır.",
    tasks: [
      {
        title: "Kitapçığı ve öğretmen nüshasını yazdırmak",
        steps: [
          "“Baskı ayarları” bölümünde sütun sayısı, yazı boyutu, Arapça/Osmanlıca boyutu, kapak sayfası ve söz ayarlarını seçin; ayarlar bu sınav için otomatik saklanır.",
          "Son sayfada az soru kalırsa üstteki “Sığdır” düğmesiyle sayfa sayısını azaltabilirsiniz.",
          "Önizlemede “Kitapçık” ya da doğru şıkları işaretli “Öğretmen nüshası” sekmesindeyken yazdırın.",
        ],
      },
      {
        title: "Sınıf için kişiye özel yazdırmak",
        steps: [
          "Baskı ayarlarının altındaki “Sınıf için kişiye özel yazdır” bağlantısına tıklayın.",
          "Sınıfı, kitapçık dağıtımını (A/B sırayla ya da tek tür) seçin.",
          "Sınava gelmeyen öğrencinin “Basılacak öğrenciler” listesindeki işaretini kaldırın, sonra yazdırın.",
          "“Arkalı önlü” işaretliyken her öğrencinin kitapçığı ve optiği yeni kâğıttan başlar; tek yüze basıyorsanız işareti kaldırın.",
        ],
      },
    ],
    faq: [
      {
        q: "“Kitapçığa çözüm QR’ı ekle” ne işe yarar?",
        a: "Öğrenci QR kodu okutunca çözüm sayfası açılır. Sayfa, cevap anahtarı ekranında “Çözümleri yayınla” düğmesine basılana kadar kapalıdır.",
      },
      {
        q: "Hazır kaydettiğim denemenin kitapçığı neden yok?",
        a: "Kitapçık yalnızca soru havuzundan kurulan denemelerde hazırlanır. Hazır denemenin optik formunu deneme sayfasındaki “Optik formu yazdır” düğmesiyle basabilirsiniz.",
      },
    ],
    related: [{ href: "/kurum/denemeler/havuzdan", label: "Havuzdan sınav / çalışma kağıdı" }],
  },

  {
    paths: ["/kurum/denemeler/[id]/karne/[resultId]", "/kurum/denemeler/[id]/karneler"],
    title: "Öğrenci karnesi",
    purpose: "Öğrencinin denemedeki netini, sırasını, ders ve konu başarısını ve yanlış yaptığı soruları gösterir; tek tek ya da toplu yazdırılır.",
    tasks: [
      {
        title: "Tek karne yazdırmak",
        steps: [
          "Sıralı sonuç listesinde öğrencinin adına tıklayın.",
          "“Karneyi yazdır” düğmesine basın.",
        ],
      },
      {
        title: "Bir sınıfın bütün karnelerini yazdırmak",
        steps: [
          "Sıralı sonuç listesinde sınıfı seçip “Tüm karneleri yazdır” düğmesine basın.",
          "Açılan “Toplu karne” sayfasında “Tümünü yazdır” düğmesine basın; her karne ayrı sayfaya basılır.",
        ],
      },
    ],
    faq: [
      {
        q: "“Tahmini puan” nasıl bulunur?",
        a: "Bölüm netlerinden, cevap anahtarı ekranındaki “Tahmini puan ayarları” ile hesaplanır. Resmî sınav puanı değildir.",
      },
    ],
  },

  {
    paths: ["/kurum/denemeler/[id]/benzer"],
    title: "Yanlışlardan çalışma kağıdı ve deneme",
    purpose: "Yanlış ya da boş bırakılan soruları konuya göre toplar; havuzdaki benzer, aynı kazanım ve aynı konu sorularından çalışma kağıdı, deneme ya da ikisini birden hazırlar.",
    tasks: [
      {
        title: "Tekrar materyali hazırlamak",
        steps: [
          "Aynı soruyu yeniden sormak için soldaki “Aynı soruyu kullan” kutusunu işaretleyin; hepsi için “Yanlışların hepsini işaretle” düğmesini kullanın.",
          "Sağdaki benzer, aynı kazanım ve aynı konu önerilerinden seçin ya da “Bu konudan X soru seç” ve “Her konudan yanlış sayısı kadar taze soru seç” kısayollarına basın.",
          "Tek kayıt için “Çalışma kağıdı hazırla” veya “Deneme hazırla” ile kurma ekranını ders bölümleri korunarak açın.",
          "İkisi için “İkisini birden oluştur” düğmesine basın; dağıtımı ve deneme uygunluğunu kontrol edip tek işlemde kaydedin.",
        ],
      },
    ],
    faq: [
      {
        q: "Öğrenciye bir şey gönderiliyor mu?",
        a: "Hayır. Çalışma kağıdı ve denemeyi siz oluşturup yazdırırsınız; öğrenciye kendiliğinden bir şey gitmez.",
      },
      {
        q: "Öneriler nasıl sıralanır?",
        a: "Önce benzer ve aynı sorular, ardından aynı kazanım, ardından aynı konu soruları gelir. Her katmanda sınıfın görmediği, aynı düzey ve en az kullanılan sorular öndedir.",
      },
      {
        q: "Denemeye uygun olmayan soru varsa ne olur?",
        a: "İkisini birden oluştururken açık uçlu, boşluk doldurma veya cevapsız sorular listelenir; tek tıkla denemeden çıkarabilirsiniz, çalışma kağıdında kalırlar.",
      },
    ],
    related: [{ href: "/kurum/soru-havuzu", label: "Soru havuzu" }],
  },
];
