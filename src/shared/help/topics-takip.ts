/**
 * Yardım konuları: soru havuzu, haftalık takip, raporlar, veli raporları ve öğrenci sayfası.
 * Düğme, sekme ve alan adları ekrandaki yazılışlarıyla “tırnak” içinde verilir.
 */
import type { HelpTopic } from "./types";
import { HELP_VIDEOS } from "./videos";

export const TOPICS_TAKIP: HelpTopic[] = [
  {
    paths: ["/kurum/soru-havuzu"],
    title: "Soru havuzu",
    purpose: "Kurumun sorularını tek yerde toplar; süzer, düzenler, onaylar ve sınav hazırlamaya açarsınız.",
    video: HELP_VIDEOS.pdfQuestions,
    tasks: [
      {
        title: "Havuza soru eklemek",
        steps: [
          "Sağ üstteki “+ Soru ekle” düğmesine basın.",
          "“Soru yaz” ile yeni soru yazın (içeride hazır metin için “Yapıştır ve böl” sekmesi de vardır).",
          "Kitap ya da sayfa fotoğrafı için “PDF veya fotoğraftan kes” seçin.",
        ],
      },
      {
        title: "Soruları süzmek ve toplu değiştirmek",
        steps: [
          "Arama kutusuna bir kelime yazın ya da ders ve düzey seçip “Ara” düğmesine basın.",
          "Zorluk, kaynak, kullanım, tekrar ve eksik bilgi için “Filtreler” düğmesini kullanın.",
          "Kartları işaretleyin; “Bilgilerini değiştir…”, “Arşive kaldır” ya da “Sil” ile topluca işlem yapın.",
        ],
      },
      {
        title: "Onay bekleyen soruları onaylamak",
        steps: [
          "Üstteki “Onay bekleyen” görünümünü açın.",
          "“Havuzda aynısı var”, “Cevabı eksik”, “Sorunsuz görünen” gibi gruplardan birini seçin.",
          "Soruları inceleyip kartta “Onayla” ya da seçtikten sonra “Seçilenleri onayla” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Neden bazı sorular “Onay bekleyen” bölümünde?",
        a: "Yapay zekâ ile eklenen sorular önce onayınızı bekler. Onaylanana kadar havuzda ve sınav kurarken görünmez.",
      },
      {
        q: "Arşive kaldırmakla silmek arasındaki fark nedir?",
        a: "Arşive kaldırılan soru silinmez, eski kitapçıklarda yerinde kalır ve “Arşivden çıkar” ile geri alınabilir. Silme geri alınamaz.",
      },
      {
        q: "Aynı soru iki kez girildiyse ne yapmalıyım?",
        a: "“Filtreler” içinden “Tekrar” süzgecini seçin ve “Tekrarları seç” düğmesine basın. Her grupta bir soru kalır, diğerlerini arşive kaldırabilir ya da silebilirsiniz.",
      },
    ],
    related: [
      { href: "/kurum/denemeler/havuzdan", label: "Havuzdan sınav" },
      { href: "/kurum/denemeler", label: "Denemeler" },
      { href: "/kurum/mufredat", label: "Müfredat" },
    ],
  },
  {
    paths: ["/kurum/soru-havuzu/yaz"],
    title: "Soru yaz",
    purpose: "Soruları tek tek yazar ya da Word’deki ya da yapay zekâ sohbetindeki soruları yapıştırıp ayrı sorulara böler, havuza kaydedersiniz.",
    tasks: [
      {
        title: "Tek soru yazmak",
        steps: [
          "“Tek tek yaz” seçiliyken üstte ders, düzey ve isterseniz konu, zorluk seçin.",
          "Soru türünü seçin, soru metnini ve şıkları yazın; doğru şıkkın harfine tıklayın.",
          "“Kaydet ve yenisini yaz” ya da “Kaydet ve havuza dön” düğmesine basın.",
        ],
      },
      {
        title: "Hazır soruları topluca eklemek",
        steps: [
          "“Yapıştır ve böl” seçeneğine geçin; sorularınızın Word, PDF ya da metinde mi, yapay zekâ sohbetinde mi olduğunu seçin.",
          "Soruları kutuya yapıştırın. Sohbetteyse önce “Komutu kopyala” ile alınan komutu o sohbete gönderip gelen metni yapıştırın.",
          "Sağdaki önizlemede bulunan soruları kontrol edin; türü düzeltin, istemediğinizi “Çıkar” ile ayırın.",
          "Ders ve düzeyi seçip “… soruyu havuza kaydet” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Yapıştırdığım metin nasıl sorulara bölünüyor?",
        a: "Her soru bir numarayla başlamalı; şıklar A) B) biçiminde, cevap “Cevap: C” ya da sonda bir cevap anahtarıyla yazılabilir. Ayrıntı için “Hangi düzen tanınır?” bölümünü açın.",
      },
      {
        q: "Soruya şekil ya da resim ekleyebilir miyim?",
        a: "Evet, “+ Görsel / şekil ekle” ile ekleyebilir ya da resmi soru kutusuna yapıştırabilirsiniz. Yapıştırarak eklediğiniz sorulara görseli kaydettikten sonra “Düzenle” ile eklersiniz.",
      },
    ],
    related: [{ href: "/kurum/soru-havuzu", label: "Soru havuzu" }],
  },
  {
    paths: ["/kurum/soru-havuzu/kaynaklar", "/kurum/soru-havuzu/kes/[id]"],
    title: "Kaynaktan soru kes",
    purpose: "Kitap PDF’i ya da sayfa fotoğrafı yükler, soruları sayfadan kutulayarak kesip havuza eklersiniz.",
    video: HELP_VIDEOS.pdfQuestions,
    tasks: [
      {
        title: "Kaynak yüklemek",
        steps: [
          "“Kaynak adı” alanına kitabın adını yazın; boş bırakırsanız dosya adı kullanılır.",
          "“Dosya” alanından PDF ya da sayfa fotoğraflarını seçin.",
          "“Yükle ve kesmeye başla” düğmesine basın.",
        ],
      },
      {
        title: "Soruları kesip havuza eklemek",
        steps: [
          "Sağdaki “Bu kaynaktaki sorular için” bölümünde ders, düzey ve konuyu seçin.",
          "Otomatik bulunan kutuları kontrol edin; eksik soruyu boş alanda sürükleyerek kutulayın.",
          "“İlk soru no” ve “Okuma sırası” ile numaraları düzeltin; seçili kutuda A–E tuşuyla cevabı işaretleyin.",
          "“Havuza ekle” düğmesine basın ve sonraki sayfaya geçin.",
        ],
      },
    ],
    faq: [
      {
        q: "Sorular sayfada doğru bulunmadıysa ne yapmalıyım?",
        a: "“Otomatik bul” bölümündeki “Az böl / Çok böl” ayarını değiştirip “Bu sayfada yeniden bul” düğmesine basın. Elle çizdiğiniz ve numara verdiğiniz kutular korunur.",
      },
      {
        q: "“Soru bulucu bu PDF'i işleyemedi” yazıyorsa ne yapmalıyım?",
        a: "Yanındaki “Yeniden dene” bağlantısına basın. Bu sırada basit bulma ile ya da kutuları elle çizerek kesmeye devam edebilirsiniz.",
      },
      {
        q: "Kaynağı silersem kesilen sorular da silinir mi?",
        a: "Hayır. Kaynak silinir ama kesilmiş sorular havuzda kalır.",
      },
    ],
    related: [{ href: "/kurum/soru-havuzu", label: "Soru havuzu" }],
  },
  {
    paths: ["/kurum/yapay-zeka"],
    title: "Yapay zekâ bağlantısı",
    purpose: "Yapay zekâ aracınızı Ders Takip’e bağlayıp soru havuzuna soru yazdırabilir veya aktartabilirsiniz.",
    tasks: [
      {
        title: "Promptla bağlantı kurmak",
        steps: [
          "Sol menüden “Yapay zekâ bağlantısı” sayfasını açın.",
          "“Promptu kopyala” düğmesine basıp metni yapay zekâ aracınıza yapıştırın.",
          "Ders Takip izin ekranı açıldığında kurum yöneticisi hesabıyla birimi seçip bağlantıyı onaylayın.",
        ],
      },
      {
        title: "Elle bağlantı kurmak veya kaldırmak",
        steps: [
          "“Aracınıza göre kurulum” altında kendi aracınızı açın ve adımları izleyin.",
          "Bir aracın erişimini kesmek için “Bağlantıları yönet” listesinden “Bağlantıyı kaldır”a basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Yapay zekânın eklediği sorular hemen kullanılır mı?",
        a: "Sorular “Onay bekleyen” bölümüne gelir. Onayladığınız sorular sınava eklenebilir.",
      },
      {
        q: "Birden fazla birimim var. Yapay zekâ hangisine soru ekler?",
        a: "Her bağlantı tek birime bağlıdır; birimi izin ekranında siz seçersiniz. Başka bir birim için o birime geçip bu sayfadan ayrı bir bağlantı kurun.",
      },
    ],
    related: [{ href: "/kurum/soru-havuzu", label: "Soru havuzu" }],
  },
  {
    paths: ["/sorular"],
    title: "Soru havuzu",
    purpose: "Kurum havuzundaki ve genel havuzdaki soruları görür, kendi sorularınızı yazıp paylaşım isteği gönderirsiniz.",
    tasks: [
      {
        title: "Kurumun sorularına bakmak",
        steps: [
          "“Kurum havuzu” sekmesini açın.",
          "“Ders” ve “Düzey” seçip “Süz” düğmesine basın.",
        ],
      },
      {
        title: "Kişisel soru yazıp paylaşmak",
        steps: [
          "“Sorularım” sekmesinde “+ Kişisel soru yaz” düğmesine basın.",
          "Ders, düzey, soru türü, soru metni ve cevabı girip “Kişisel soruyu kaydet” düğmesine basın.",
          "Soruyu kuruma ya da genele açmak için “Kurum” veya “Genel” seçip “Paylaşım iste” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Paylaştığım soru ne zaman havuzda görünür?",
        a: "Kurum yöneticisi ya da etüt mesulü isteği onaylayınca görünür. Onay beklerken “İsteği geri çek” ile vazgeçebilirsiniz.",
      },
      {
        q: "“Sorularım” sekmesini neden göremiyorum?",
        a: "Bu sekme yalnızca kendi hesabıyla giriş yapan kullanıcılara görünür.",
      },
    ],
  },
  {
    paths: ["/kurum/takip"],
    title: "Haftalık takip",
    purpose: "Bu hafta ilgilenilmesi gereken öğrencileri, sınıfları, dersleri ve eksik girişleri tek ekranda gösterir.",
    tasks: [
      {
        title: "Dikkat isteyen öğrencileri görmek",
        steps: [
          "“Dikkat isteyenler” sekmesinde öğrencilerin nedenlerini inceleyin. Devam gerekçesinden ilgili dönemin kayıtlarını, eksik girişlerden dersin yoklamasını açabilirsiniz.",
          "Ayrıntı için öğrencinin adına tıklayıp öğrenci sayfasını açın.",
          "Sağdaki “Girişi eksik”, “Plana göre geride” listelerinden ilgili öğretmen ve derslere bakın.",
        ],
      },
      {
        title: "Kapsamı daraltmak",
        steps: [
          "Etüt mesulüyseniz “Sınıfım” ile kendi sınıflarınızı, “Tüm kurum” ile bütün kurumu görün.",
          "Tek bir sınıf için listeden sınıfı seçip “Göster” düğmesine basın.",
        ],
      },
      {
        title: "Sınıfları ve dersleri karşılaştırmak",
        steps: [
          "“Sınıflar” sekmesinde devam, ödev ve sözlü/yazılı ortalamalarını karşılaştırın.",
          "“Dersler” sekmesinde aynı dersin sınıflar arasındaki ortalamasına ve plan durumuna bakın.",
          "Sıra dışı sonuçları ortalamadan ayırmak için “Uç değerleri ayır” anahtarını açın.",
        ],
      },
    ],
    faq: [
      {
        q: "Bir öğrenci neden “Dikkat isteyenler” listesine giriyor?",
        a: "Son 14 günde derslerinin önemli bir kısmına gelmeme, aynı derste belirgin not düşüşü ya da düşük ortalama, birden çok yapılmayan ödev veya grubunun çok altında kalan bir sonuç listeye girmesine yol açar. Kuralların tamamı listenin üstünde yazar.",
      },
      {
        q: "“Öğretmenler” sekmesi bir sıralama mı?",
        a: "Hayır. Son 14 günün yoklama, konu işaretleme ve sözlü/yazılı giriş düzenini görmek içindir.",
      },
    ],
    related: [
      { href: "/kurum/analiz", label: "Raporlar" },
      { href: "/kurum/yoklama", label: "Yoklama" },
      { href: "/kurum/takvim", label: "Takvim ve yıllık plan" },
    ],
  },
  {
    paths: ["/kurum/hazirlik"],
    title: "Hazırlık",
    purpose: "Açık lisede her öğrencinin bu dönemki derslerinde son dönem denemesi puanını gösterir. Renkler sınava hazır, sınırda ya da hazır olmayan dersleri ayırır.",
    video: HELP_VIDEOS.officialResults,
    tasks: [
      {
        title: "Bir dersten hazır olmayan öğrencileri bulmak",
        steps: [
          "“Dersler” sekmesini açın. Liste hazır olmayan öğrencisi çok olan dersten başlar.",
          "Dersin satırındaki “Hazır değil” sayısına basın. Yalnızca o dersten hazır olmayan öğrenciler listelenir.",
          "Öğrencinin adına basarak profiline geçin.",
        ],
      },
      {
        title: "Mezuniyete kalan krediyi görmek",
        steps: [
          "“Kredi” sekmesini açın. Liste mezuniyete en az kredisi kalan öğrenciden başlar.",
          "Önceki kredisi girilmemiş öğrencilerin kredisini “Önceki kredileri aktar” ile ya da öğrenci kartından girin.",
          "Öğrencinin adına basınca kartında sonraki dönem için ders önerisi görünür.",
        ],
      },
      {
        title: "Eşikleri değiştirmek",
        steps: [
          "“Eşikleri değiştir” bağlantısını açın (yalnızca kurum yöneticisi görür).",
          "“Hazır” eşiğini ve geçme puanını yazıp “Eşikleri kaydet” düğmesine basın. Renkler hemen yeniden hesaplanır.",
        ],
      },
    ],
    faq: [
      {
        q: "Puan hangi denemeden geliyor?",
        a: "Öğrencinin o dersten girdiği, sonucu kaydedilmiş en son dönem denemesinden. Ok, aynı dersin bir önceki denemesine göre artışı ya da düşüşü gösterir. Hiç denemesi yoksa ders gri görünür.",
      },
      {
        q: "Varsayılan eşikler neden 60 ve 50?",
        a: "50, Açık Öğretim Lisesinde dersten geçme puanıdır. 60 ve üstü güvenli sayılır, 50–59 arası sınırdadır. İkisini de birim için değiştirebilirsiniz.",
      },
      {
        q: "“Resmî sonuçlar” sekmesi neyi gösterir?",
        a: "Dönem sınavı sonuçları girildikten sonra, son denemede hazır, sınırda ya da hazır olmayan öğrencilerin resmî sınavda ne kadarının geçtiğini gösterir. Böylece denemelerin sınavı ne kadar iyi öngördüğü görülür.",
      },
    ],
    related: [
      { href: "/kurum/hazirlik/resmi-sonuclar", label: "Resmî sınav sonuçları" },
      { href: "/kurum/denemeler", label: "Dönem denemeleri" },
      { href: "/kurum/ogrenciler/donem-dersleri", label: "Dönemlik ders aktarımı" },
    ],
  },
  {
    paths: ["/kurum/hazirlik/onceki-krediler"],
    title: "Önceki krediler",
    purpose: "Açık lise öğrencilerinin bizden önce kazandığı toplam krediyi Excel ile girer. Mezuniyete kalan kredi bu sayıyla hesaplanır.",
    tasks: [
      {
        title: "Önceki kredileri Excel ile girmek",
        steps: [
          "“Excel şablonunu indir” düğmesine basın. Şablonda dönemlik dersi olan öğrenciler vardır.",
          "“Önceki Kredi” sütununa öğrencinin bize gelmeden önce kazandığı toplam krediyi yazın.",
          "Dosyayı seçip “Önizle”, ardından “Aktarımı onayla” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Önceki krediyi nereden bulurum?",
        a: "Öğrencinin AÖL not döküm belgesindeki toplam kredi. Bizde resmî sonucu girilen dersler ayrıca sayılır; onları önceki krediye eklemeyin.",
      },
    ],
    related: [
      { href: "/kurum/hazirlik?view=kredi", label: "Hazırlık · Kredi" },
    ],
  },
  {
    paths: ["/kurum/hazirlik/resmi-sonuclar"],
    title: "Resmî sınav sonuçları",
    purpose: "AÖL dönem sınavı sonuçlarını Excel ile toplu olarak girer. Sonuçlar Hazırlık sayfasında denemelerle karşılaştırılır.",
    video: HELP_VIDEOS.officialResults,
    tasks: [
      {
        title: "Sonuçları Excel ile girmek",
        steps: [
          "“Excel şablonunu indir” düğmesine basın. Şablonda bu dönemin bütün öğrenci–dersleri vardır.",
          "“Puan” sütununa 0–100 arası puanı, sınava girmeyen öğrenci için “G” yazın; boş bıraktığınız satırlar değişmez.",
          "Dosyayı seçip “Önizle” düğmesine, özeti kontrol ettikten sonra “Aktarımı onayla” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Tek bir öğrencinin sonucunu nasıl düzeltirim?",
        a: "Öğrencinin kartında “Dönemlik dersler” tablosundaki “Resmî sınav” kutusuna puanı ya da “G” yazıp Enter’a basın. Kutuyu boşaltırsanız sonuç silinir.",
      },
      {
        q: "Geçme puanı nereden geliyor?",
        a: "Açık Öğretim Kurumları Yönetmeliğine göre dersten geçme puanı 100 üzerinden 50’dir. Bu değer Hazırlık eşiklerinden bağımsızdır.",
      },
    ],
    related: [
      { href: "/kurum/hazirlik?view=sonuclar", label: "Hazırlık · Resmî sonuçlar" },
    ],
  },
  {
    paths: ["/kurum/analiz"],
    title: "Raporlar",
    purpose: "Deneme gelişimini, birleştirilmiş karneleri, başarı skorunu, öğretmen performansını ve yıllık plan durumunu gösterir.",
    tasks: [
      {
        title: "Doğru sekmeyi seçmek",
        steps: [
          "“Sınıf gelişimi” sınıfların deneme netlerini zamana göre, “Birleştirilmiş karne” birden çok denemenin ortalamasını gösterir.",
          "“Başarı skoru” öğrencileri risk durumuna göre, “Öğretmen & ders performansı” derslerin deneme sonuçlarını listeler.",
          "“Yıllık plan” geride kalan dersleri, “Devamsızlık raporları” yoklama tablolarını açar.",
        ],
      },
      {
        title: "Risk altındaki öğrencileri bulmak",
        steps: [
          "“Başarı skoru” sekmesini açın.",
          "Bir sınıf seçin ve “Risk durumu” bölümünden “Risk altında” düğmesine basın.",
          "“Neden” sütununu okuyun; öğrencinin adına tıklayarak ayrıntıya geçin.",
        ],
      },
      {
        title: "Birkaç denemeyi birlikte değerlendirmek",
        steps: [
          "“Birleştirilmiş karne” sekmesinde “Seçili sınavlar ortalaması” ya da “Sınıf birleştirilmiş karne” seçin.",
          "Sınav türünü, sınıfı ve dahil edilecek denemeleri seçip “Uygula” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Başarı skoru nasıl hesaplanıyor?",
        a: "Akademik düzey, Gelişim, Deneme katılımı, Devam ve Ödev boyutlarının ağırlıklı ortalamasıdır; verisi olmayan boyut hesaba katılmaz. İki boyuttan azı ölçüldüyse “Yeterli veri yok” yazar. Gelişimde yalnız soru sayısı benzer denemelerin netleri karşılaştırılır. Ağırlıkları ve “İyi / İzlenmeli” eşiklerini sekmenin altındaki “Skor nasıl hesaplanıyor, ayarlar” bölümünden değiştirebilirsiniz.",
      },
      {
        q: "Veliler başarı skorunu görür mü?",
        a: "Hayır. Skor kurum içi bir izleme aracıdır; veli karnesinde gösterilmez.",
      },
    ],
    related: [
      { href: "/kurum/takip", label: "Haftalık takip" },
      { href: "/kurum/denemeler", label: "Denemeler" },
      { href: "/kurum/veli-karnesi", label: "Veli raporları" },
    ],
  },
  {
    paths: ["/kurum/raporlar"],
    title: "Devamsızlık raporları",
    purpose: "Seçtiğiniz tarih aralığı ve sınıf için devamsızlık, gelmeyen öğrenci ve ders sayısı tablolarını hazırlar.",
    tasks: [
      {
        title: "Devamsızlık raporu almak",
        steps: [
          "Üstten raporu seçin: “Öğrenci Bazında Devamsızlık”, “Gelmeyen Öğrenciler” ya da diğerleri.",
          "“Başlangıç”, “Bitiş” tarihlerini ve sınıfı seçip “Uygula” düğmesine basın.",
          "Tabloyu “Excel'e aktar” ile indirin ya da sağ üstteki “Yazdır” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Velisini aramam gereken öğrencileri nasıl bulurum?",
        a: "“Gelmeyen Öğrenciler” raporu her devamsızlık kaydını veli adı ve telefonuyla birlikte listeler.",
      },
    ],
    related: [
      { href: "/kurum/yoklama", label: "Yoklama" },
      { href: "/kurum/analiz", label: "Raporlar" },
    ],
  },
  {
    paths: ["/kurum/veli-karnesi"],
    title: "Veli raporları",
    purpose: "Seçilen dönemin deneme, ödev ve devam özetini velilere giriş gerektirmeyen bir bağlantıyla gönderirsiniz.",
    video: HELP_VIDEOS.parentReport,
    tasks: [
      {
        title: "Bir sınıfın velilerine karne göndermek",
        steps: [
          "“Sınıf” ile dönem tarihlerini seçin; tarihleri değiştirdiyseniz “Dönemi uygula” düğmesine basın.",
          "“Tüm sınıfa bağlantı oluştur” ya da öğrencileri seçip “Seçilen … öğrenciye bağlantı oluştur” düğmesine basın.",
          "Her öğrencinin satırındaki “WhatsApp” ya da “Kopyala” düğmesiyle mesajı veliye gönderin.",
        ],
      },
      {
        title: "Karneye öğretmen görüşü eklemek",
        steps: [
          "Öğrencinin satırında “✎ Görüş” düğmesine basın.",
          "Görüşü yazıp “Kaydet” düğmesine basın; veli karnesinde görünür.",
        ],
      },
    ],
    faq: [
      {
        q: "Veli bağlantıyı açınca ne görür?",
        a: "Giriş yapmadan yalnızca kendi çocuğunun bilgilerini görür: seçilen dönemin denemeleri, sözlü ve yazılı notları, ödevleri, devamsızlığı ve varsa öğretmen görüşü.",
      },
      {
        q: "Gönderdiğim bağlantıyı iptal edebilir miyim?",
        a: "Evet. Satırdaki “⋯” menüsünden “Bağlantıyı iptal et” ya da “Yeni bağlantı üret” seçin; eski bağlantı artık çalışmaz.",
      },
      {
        q: "Velinin karneyi açıp açmadığını nasıl anlarım?",
        a: "“Durum” sütununda “Veli gördü” ve görme zamanı yazar.",
      },
    ],
    related: [
      { href: "/kurum/veli-bulteni", label: "Düzenli veli raporu" },
      { href: "/kurum/ogrenciler", label: "Öğrenciler" },
    ],
  },
  {
    paths: ["/kurum/veli-karnesi/yazdir"],
    title: "Veli karneleri",
    purpose: "Bir sınıfın ya da tek öğrencinin veli karnesini önizler ve kâğıda basarsınız.",
    tasks: [
      {
        title: "Karneleri yazdırmak",
        steps: [
          "Karneleri ekranda gözden geçirin.",
          "Sağ üstteki “Yazdır” düğmesine basın; her karne ayrı sayfaya basılır.",
        ],
      },
    ],
    related: [{ href: "/kurum/veli-karnesi", label: "Veli raporları" }],
  },
  {
    paths: ["/kurum/veli-bulteni"],
    title: "Düzenli veli raporu",
    purpose: "Haftanın (ya da birimin rapor sıklığındaki aralığın) deneme, ödev ve devam özetini her veliye kısa bir mesajla gönderir, kime gittiğini izlersiniz.",
    video: HELP_VIDEOS.parentReport,
    tasks: [
      {
        title: "Rapor mesajlarını göndermek",
        steps: [
          "Ok düğmeleriyle rapor aralığını, üstteki düğmelerden sınıfı seçin.",
          "“Sıradaki: …, WhatsApp” düğmesine basarak mesajları sırayla gönderin.",
          "WhatsApp kullanmıyorsanız “Bekleyen … mesajı kopyala” ile hepsini birden alın.",
          "Mesajı ilettikten sonra öğrencinin kartında “Gönderildi olarak işaretle” düğmesine basın.",
        ],
      },
      {
        title: "Bir veliye not eklemek",
        steps: [
          "Öğrencinin kartında “Öğretmen notu ekle” düğmesine basın.",
          "Notu yazıp “Notu kaydet” düğmesine basın; not o aralığın mesajına eklenir.",
        ],
      },
      {
        title: "Mesaj metnini değiştirmek",
        steps: [
          "Sayfanın altındaki “Mesaj şablonu” bölümünü açın.",
          "“Giriş” ve “Kapanış” metinlerini düzenleyip “Şablonu kaydet” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Bazı öğrencilerde neden “Risk altında” yazıyor?",
        a: "Başarı skoru risk düzeyinde olan öğrenciler işaretlenir; bu öğrencilere kısa bir not eklemeniz önerilir. Skorun kendisi veliye gösterilmez.",
      },
      {
        q: "Mesajda karne bağlantısı yoksa ne yapmalıyım?",
        a: "Üstteki “… öğrenciye karne bağlantısı oluştur” düğmesine basın. Bağlantısı olmayan öğrencilerin mesajı bağlantısız gider.",
      },
      {
        q: "Rapor haftada bir değil de daha sık gidebilir mi?",
        a: "Evet. Kurum yöneticisi sayfanın üstündeki “Rapor sıklığı”ndan haftalık, haftada iki (Pazartesi–Çarşamba, Perşembe–Pazar) ya da iki haftada bir seçer.",
      },
    ],
    related: [
      { href: "/kurum/veli-karnesi", label: "Veli karnesi" },
      { href: "/kurum/analiz", label: "Raporlar" },
    ],
  },
  {
    paths: ["/kurum/ogrenciler/[id]"],
    title: "Öğrenci sayfası",
    purpose: "Bir öğrencinin denemelerini, notlarını, ödev ve devam durumunu, başarı skorunu ve veli karnesini tek yerde gösterir.",
    tasks: [
      {
        title: "Veliye karne bağlantısı göndermek",
        steps: [
          "“Veli karnesi” bölümünde “Veli bağlantısı oluştur” düğmesine basın.",
          "“WhatsApp ile gönder” ya da “Bağlantıyı kopyala” ile veliye iletin.",
          "Göndermeden önce görmek için “Önizle / yazdır” düğmesini kullanın.",
        ],
      },
      {
        title: "Öğrenciye özel deneme hazırlamak",
        steps: [
          "“Sınavlar” bölümünde “Özel deneme hazırla” düğmesine basın.",
          "Açılan ekranda havuzdan soruları seçip öğrenciye özel denemeyi hazırlayın.",
        ],
      },
      {
        title: "Öğrenci bilgilerini düzeltmek",
        steps: [
          "Sayfanın altındaki “Öğrenci bilgilerini düzenle” bölümünü açın.",
          "Numara, sınıf ya da veli bilgilerini düzeltip “Kaydet” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "“Konu eksikleri” neye göre listeleniyor?",
        a: "Öğrencinin girdiği bütün denemelerde doğru oranı %50’nin altında kalan konular listelenir.",
      },
      {
        q: "Veli bağlantısını kapatabilir miyim?",
        a: "Evet. “İptal et” bağlantıyı kapatır, “Yenile” yeni bir bağlantı üretir; iki durumda da eski bağlantı çalışmaz.",
      },
    ],
    related: [
      { href: "/kurum/ogrenciler", label: "Öğrenciler" },
      { href: "/kurum/analiz", label: "Raporlar" },
      { href: "/kurum/veli-karnesi", label: "Veli raporları" },
    ],
  },
  {
    paths: ["/kurum/ogrenciler/[id]/birlesik"],
    title: "Birleştirilmiş karne",
    purpose: "Öğrencinin aynı türdeki bütün denemelerini tek karnede toplar: ortalama net, gelişim, eksik ve güçlü konular.",
    tasks: [
      {
        title: "Birleştirilmiş karneyi yazdırmak",
        steps: [
          "Üstteki düğmelerden sınav türünü seçin.",
          "Denemeler tablosunu, net gelişimini ve konu analizini gözden geçirin.",
          "“Yazdır” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Karnedeki puan resmî puan mı?",
        a: "Hayır. Puanlar tahminidir; resmî sınav puanı değildir.",
      },
    ],
    related: [{ href: "/kurum/denemeler", label: "Denemeler" }],
  },
  {
    paths: ["/kurum/devre-karnesi"],
    title: "Dönem / devre karnesi",
    purpose: "Birimdeki öğrencilerin dönem değerlendirmesini, çoklu sorumlu görüşlerini ve seçtiğiniz karne tasarımını tek ekranda hazırlar ve yazdırır.",
    video: HELP_VIDEOS.termReport,
    tasks: [
      {
        title: "Değerlendirme formunu doldurmak",
        steps: [
          "Üstten sınıf/grubu ve dönemi seçin, “Değerlendirme” sekmesinde kalın.",
          "İlk kez kullanıyorsanız hazır şablonlardan birini seçin veya özel kriter ve ek alan ekleyin.",
          "Hücreye tıklayarak derece değiştirin; sütun başlığıyla tüm sınıfı tek tıkla doldurun.",
        ],
      },
      {
        title: "Görüşleri toplamak",
        steps: [
          "“Görüşler” sekmesine geçin; üstteki kaynaklardan etüt mesulü, yönetici veya ders seçin.",
          "İsterseniz “+ Özel görüş başlığı” ile yeni bir görüş kaynağı ekleyin.",
          "Görüşleri yazın; alandan çıkınca kaydedilir. Ders öğretmenleri “Kanaat” sekmesinden de yazabilir.",
        ],
      },
      {
        title: "Tasarım seçip yazdırmak",
        steps: [
          "“Karne ve tasarım” sekmesinde logo, kalıp, renk, başlık, imza ve görünecek blokları ayarlayın.",
          "Dönemde gösterilecek denemeleri, yazılıları ve görüşleri işaretleyip kaydedin.",
          "“Karneleri yazdır” düğmesiyle her öğrencinin karnesini ayrı A4 sayfasında basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Kurum ortalaması nasıl hesaplanır?",
        a: "Aynı başlıklı yazılı veya uygulama değerlendirmelerinin birim genelindeki ortalamasıdır; girmeyenler sayılmaz.",
      },
      {
        q: "Logo ve tasarım ayarlarını kim değiştirir?",
        a: "Logo, kalıp, renk ve form kriterlerini kurum yöneticisi düzenler; etüt mesulü değerlendirme, görüş ve içerik seçimi yapar.",
      },
      {
        q: "Dönemler nerede tanımlanır?",
        a: "Eğitim yılları sayfasında, seçili yılın Dönemler / Devreler bölümünde.",
      },
    ],
    related: [
      { href: "/kurum/degerlendirme", label: "Sözlü ve yazılı" },
      { href: "/kurum/egitim-yillari", label: "Eğitim yılları" },
      { href: "/kurum/veli-karnesi", label: "Veli karnesi" },
    ],
  },
  {
    paths: ["/kurum/seviye-gecisi"],
    title: "Seviye geçişi",
    purpose: "Yıl boyunca devam, şifâhî ortalaması ve ezberden her öğrenci için geçer ya da kalır önerir; kararı etüt mesulü verir.",
    video: HELP_VIDEOS.levelPromotion,
    tasks: [
      {
        title: "Karar vermek",
        steps: [
          "Üstten grubu seçin; öneri ve nedenleri tabloda görünür.",
          "“Önerileri onayla” ile kararı olmayanlara öneriyi yazın ya da her öğrencinin “Karar”ını tek tek seçin.",
          "Öneriden farklı karar sarı çerçeveyle görünür.",
        ],
      },
      {
        title: "Yeni yıla yerleştirmek",
        steps: [
          "Önce Eğitim yılları'nda yeni yılı ve gruplarını açın.",
          "“Yeni yıla yerleştirme” bölümünde önerilen grupları kontrol edin; kalan aynı gruba, geçen bir üst seviyeye önerilir.",
          "“Yeni yıla yerleştir” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Öneri eşikleri değiştirilebilir mi?",
        a: "Evet. Kurum yöneticisi “Öneri eşiklerini değiştir” bölümünden devam, şifâhî ve ezber eşiklerini girer. Verisi olmayan ölçüt öneriye katılmaz.",
      },
      {
        q: "Yerleştirme yeni yılı başlatır mı?",
        a: "Hayır. Öğrenciler yeni yılın aktarım önizlemesine yazılır; yıl, Eğitim yılları'nda etkinleştirilince başlar.",
      },
    ],
    related: [
      { href: "/kurum/devre-karnesi", label: "Devre karnesi" },
      { href: "/kurum/egitim-yillari", label: "Eğitim yılları" },
    ],
  },
  {
    paths: ["/kurum/okul-notlari", "/kurum/okul-notlari/aktar"],
    title: "Okul notları",
    purpose: "Öğrencinin okulda aldığı yazılı ve performans notlarını dönem dönem tutar; dönem puanını ve zayıf dersleri gösterir.",
    video: [HELP_VIDEOS.schoolGrades, HELP_VIDEOS.schoolGradeImport],
    tasks: [
      {
        title: "Notları elle girmek",
        steps: [
          "Üstten sınıfı, altından dönemi seçin.",
          "Ders şeridinden bir ders seçin; Y1, Y2 yazılı, P1, P2 performans notudur.",
          "Notu yazın; hücreden çıkınca kaydedilir. Hücreyi boşaltırsanız not silinir.",
        ],
      },
      {
        title: "Excel’den toplu aktarmak",
        steps: [
          "“Excel’den aktar” düğmesine basın, sınıfı ve dönemi seçin.",
          "“Excel şablonunu indir” ile girilmiş notlarla dolu şablonu alın ve doldurun.",
          "Dosyayı seçip “Önizle”ye basın; özet doğruysa “Aktarımı onayla”ya basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Hangi dersler listelenir?",
        a: "Sınıfın türü “Okul” olan ve ders kataloğuna bağlı dersleri. Ders yoksa Dersler sayfasından ekleyin.",
      },
      {
        q: "Dönem puanı nasıl hesaplanır?",
        a: "Girilen yazılı ve performans notlarının ortalamasıdır. Yıl sonu ortalaması dönem puanlarının ortalamasıdır; 50’nin altı zayıf sayılır.",
      },
      {
        q: "Excel’de boş bıraktığım hücre notu siler mi?",
        a: "Hayır. Boş hücre var olan notu değiştirmez; notu silmek için çizelgede hücreyi boşaltın.",
      },
    ],
    related: [
      { href: "/kurum/okul-devamsizligi", label: "Okul devamsızlığı" },
      { href: "/kurum/dersler", label: "Dersler" },
      { href: "/kurum/egitim-yillari", label: "Eğitim yılları" },
    ],
  },
  {
    paths: ["/kurum/okul-devamsizligi"],
    title: "Okul devamsızlığı",
    purpose: "Öğrencinin okuldaki özürlü ve özürsüz devamsızlık gününü dönem dönem tutar; yıllık toplam sınıra yaklaşınca uyarır.",
    video: HELP_VIDEOS.schoolAbsence,
    tasks: [
      {
        title: "Devamsızlık girmek",
        steps: [
          "Üstten sınıfı, altından dönemi seçin.",
          "Özürlü ve özürsüz gün sayısını yazın (yarım gün için 0,5); hücreden çıkınca kaydedilir.",
          "Çok öğrenci için “Excel’den aktar” ile şablonu doldurup aktarın.",
        ],
      },
      {
        title: "Sınırı değiştirmek",
        steps: [
          "Sayfanın altındaki “Devamsızlık sınırı” bölümünde özürsüz ve toplam gün sınırını yazın.",
          "Kaç gün kala uyarılacağını seçip “Kaydet”e basın. Bu ayarı yalnızca kurum yöneticisi değiştirir.",
        ],
      },
    ],
    faq: [
      {
        q: "Yıllık toplam nasıl hesaplanır?",
        a: "Eğitim yılının bütün dönemlerindeki gün sayıları toplanır. Sınıra eşit gün aşma sayılmaz; sınırı geçince “Sınırı aştı” görünür.",
      },
      {
        q: "Varsayılan sınır neden özürsüz 10, toplam 30?",
        a: "Ortaöğretim yönetmeliğindeki yaygın sınır budur. Okulunuzun uyguladığı sınır farklıysa ayardan güncelleyin.",
      },
    ],
    related: [
      { href: "/kurum/okul-notlari", label: "Okul notları" },
      { href: "/kurum/yoklama", label: "Yoklama" },
    ],
  },
];
