/**
 * Sayfa yardımı: planlama ve kurum yönetimi sayfaları ile öğretmen (telefon) ekranları.
 * Düğme, sekme ve alan adları ekrandaki yazılışıyla “…” içinde verilir; ekranda olmayan özellik yazılmaz.
 */
import type { HelpTopic } from "./types";
import { HELP_VIDEOS } from "./videos";

export const TOPICS_YONETIM: HelpTopic[] = [
  {
    paths: ["/kurum/ogrenciler/donem-dersleri"],
    title: "Dönemlik ders aktarımı",
    purpose: "Öğrencilerin kayıt döneminde alacağı dersleri Excel’den yükler.",
    video: HELP_VIDEOS.periodCourses,
    tasks: [{
      title: "Dönem listesini yüklemek",
      steps: [
        "“Excel şablonunu indir” düğmesine basın. “Dönemlik Dersler” sekmesine her satırda bir öğrenci ve bir ders yazın.",
        "Eğitim yılı ve kayıt dönemini seçin. Dosyayı yükleyip “Önizle” düğmesine basın. Eski “Detaylı Liste” sekmesi de desteklenir.",
        "Yeni dersleri dosyadan eklemek için “Eksik dersleri katalogda oluştur” seçeneğini işaretleyip önizleyin.",
        "Öğrenci ve ders eşleştirmelerini ve değişecek satırları kontrol edin. Eşleştirme değiştiyse önizlemeyi yenileyin.",
        "“Aktarımı onayla” düğmesine basın.",
      ],
    }],
    related: [{ href: "/kurum/denemeler/kisisel", label: "Dönem derslerinden deneme hazırla" }],
  },
  {
    paths: ["/kurum/ogrenciler/aol-aktarimi"],
    title: "AÖL sisteminden aktarım",
    purpose: "Seçtiğiniz öğrencilerin AÖL bilgileriyle AÖL öğrenci sistemine girip dönem derslerini, sınav puanlarını, kredisini ve sınav giriş belgesini çeker, önizledikten sonra kaydeder.",
    tasks: [
      {
        title: "AÖL bilgilerini girmek",
        steps: [
          "Toplu giriş için “AÖL bilgilerini toplu yükle” bölümünü açın. Her satıra Öğrenci No (kurum numarası), Okul No (AÖL okul numarası) ve şifre yazın ya da Excel/CSV dosyası seçin.",
          "İzin kutusunu işaretleyip “Bilgileri kaydet” düğmesine basın. Öğrenci kurum numarasıyla bulunur; bulunamayan satırlar listelenir.",
          "Tek öğrenci için satırdaki “Ekle” ya da “Değiştir” bağlantısına basın, AÖL okul numarasını ve şifreyi girip “Kaydet” düğmesine basın.",
          "Şifre şifreli saklanır ve ekranda hiç görünmez. AÖL okul numarası kurum öğrenci numarasından ayrıdır.",
        ],
      },
      {
        title: "Öğrencileri AÖL'den çekmek",
        steps: [
          "Listeden öğrencileri işaretleyin. Başlıktaki kutu görünen öğrencileri, “AÖL bilgisi olan herkesi seç” düğmesi bilgisi kayıtlı bütün öğrencileri seçer.",
          "“Seçilenleri AÖL'den aktar” düğmesine basın. Öğrenciler sırayla çekilir; sayfadan ayrılabilirsiniz.",
          "Alınamayan öğrencinin satırında nedeni yazar. Şifre hatasında o öğrenci için tekrar denenmez; bilgisini düzeltip yeniden seçin.",
          "Süren aktarımı “Durdur” ile kesebilirsiniz; o ana kadar alınanlar kalır.",
        ],
      },
      {
        title: "Çekilen bilgileri kaydetmek",
        steps: [
          "“Kayda aktar” bölümünde neyin kaydedileceğini seçin: dönem başında “Dönem dersleri”, resmî sınav sonuçları açıklandıktan sonra “Resmî puanlar”.",
          "Dersler kaydedilirken puanlara, puanlar kaydedilirken derslere dokunulmaz. Geçmiş dönemlerin puanları da not dökümünden alınır.",
          "Eğitim yılı ve kayıt dönemini kontrol edin. AÖL'nin bildirdiği döneme göre önerilir; farklı bir dönem seçerseniz önizlemede uyarı çıkar.",
          "“Önizle” düğmesine basın. Ders eşleştirmelerini ve eklenecek dersleri ya da puanları kontrol edin.",
          "Eşleştirme ya da seçenek değiştiyse “Önizlemeyi yenile” düğmesine basın, sonra “Kaydet” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Kredi ve sınav yeri de alınıyor mu?",
        a: "Evet. Kredi kutusu işaretliyse önceki kredi, kredi ekranındaki toplam AÖL'deki toplama eşit olacak şekilde güncellenir. Sınav giriş belgesindeki oturum, yer, salon ve sıra öğrenci profilinde görünür.",
      },
    ],
    related: [{ href: "/kurum/hazirlik", label: "Hazırlık" }, { href: "/kurum/denemeler/kisisel", label: "Dönem derslerinden deneme hazırla" }],
  },

  // ——— Planlama ———
  {
    paths: ["/kurum/ders-programi"],
    title: "Ders programı",
    purpose: "Sınıfların ve öğretmenlerin haftalık ders saatlerini kurar, çakışmaları gösterir.",
    video: HELP_VIDEOS.timetable,
    tasks: [
      {
        title: "Programa ders saati eklemek",
        steps: [
          "“Sınıfa göre” sekmesinde üstteki listeden sınıfı seçin.",
          "Dersin olacağı günün altındaki “+ Saat ekle” düğmesine basın.",
          "“Ders”, “Öğretmen”, “Günler”, “Başlangıç” ve “Bitiş” alanlarını doldurun.",
          "“Kaydet” düğmesine basın; birden çok gün seçtiyseniz aynı saat her güne eklenir.",
        ],
      },
      {
        title: "Ders saatini değiştirmek ya da silmek",
        steps: [
          "Programdaki derse tıklayın; “Ders saatini düzenle” penceresi açılır.",
          "Saati, öğretmeni ya da günleri değiştirip “Kaydet” düğmesine basın.",
          "Kaldırmak için “Sil” düğmesini kullanın; ders ve geçmiş yoklamalar korunur.",
        ],
      },
      {
        title: "Bir öğretmenin haftasını görmek",
        steps: [
          "“Öğretmene göre” sekmesine geçin.",
          "Üstteki listeden öğretmeni seçin; adının yanında haftalık ders sayısı yazar.",
        ],
      },
    ],
    faq: [
      {
        q: "Ders listede yok, ne yapmalıyım?",
        a: "Programa yalnızca Dersler sayfasında açılmış dersler eklenir. Pencerede “Dersler sayfasında ekleyin” bağlantısıyla dersi açıp geri dönün.",
      },
      {
        q: "“Yine de kaydet” ne demek?",
        a: "Etüt, özel ders ya da ortak öğrencisi olan sınıflar aynı saate denk gelince uyarı çıkar; doğruysa “Yine de kaydet” ile geçebilirsiniz. Aynı sınıfta ya da aynı öğretmende iki grup dersi çakışırsa kayıt yapılmaz.",
      },
      {
        q: "Kırmızı ve sarı çerçeveli dersler nedir?",
        a: "Kırmızı çerçeve kesin çakışma, sarı çerçeve uyarıdır. Derse tıklayıp saatini ya da öğretmenini değiştirin veya silin.",
      },
    ],
    related: [
      { href: "/kurum/dersler", label: "Dersler" },
      { href: "/kurum/personel", label: "Personel" },
      { href: "/kurum/siniflar", label: "Sınıflar" },
      { href: "/kurum/yoklama", label: "Yoklama" },
    ],
  },
  {
    paths: ["/kurum/ders-programi/ogretmen/[id]"],
    title: "Öğretmen sayfası",
    purpose: "Bir öğretmenin bu haftaki dersleri, yıllık planlara göre durumu ve sınıflarının yaklaşan 14 günü tek sayfada.",
    tasks: [
      {
        title: "Öğretmenin plan durumuna bakmak",
        steps: [
          "“Bu hafta plana göre” tablosunda her sınıf ve dersin bu hafta işlenecek konusunu görün.",
          "“Durum” sütunundaki etikete tıklayınca o planın konu takibi açılır.",
          "Planı olmayan derste “Plan oluştur” bağlantısıyla yıllık plan hazırlayın.",
        ],
      },
      {
        title: "Programını değiştirmek ya da yazdırmak",
        steps: [
          "“Programı düzenle” düğmesi ders programını bu öğretmenle açar.",
          "Sayfayı kâğıda almak için “Yazdır” düğmesine basın.",
        ],
      },
    ],
    related: [
      { href: "/kurum/personel", label: "Personel" },
      { href: "/kurum/ders-programi", label: "Ders programı" },
      { href: "/kurum/takvim/plan", label: "Yıllık ders planı" },
    ],
  },
  {
    paths: ["/kurum/takvim"],
    title: "Yıllık takvim",
    purpose: "Tatilleri, toplantıları ve etkinlikleri yıl boyunca gösterir; denemeler ve ödev teslimleri kendiliğinden eklenir.",
    tasks: [
      {
        title: "Resmî tatilleri eklemek",
        steps: [
          "“Resmî tatilleri ekle” düğmesine basıp onaylayın.",
          "Dinî bayramları ve ara tatilleri “+ Etkinlik” ile, “Tür” alanında “Tatil” seçerek ekleyin.",
        ],
      },
      {
        title: "Etkinlik eklemek",
        steps: [
          "“+ Etkinlik” düğmesine basın ya da ay görünümünde bir güne tıklayın.",
          "“Başlık”, “Tür”, “Kimin için”, “Başlangıç” ve “Bitiş” alanlarını doldurun.",
          "Velilerin görmesini istiyorsanız “Velilere göster” kutusunu işaretleyip “Kaydet” düğmesine basın.",
        ],
      },
      {
        title: "Görünümü değiştirmek",
        steps: [
          "“Ay”, “Yıl” ya da “Liste” görünümünü seçin; ‹ › ile önceki ve sonraki döneme geçin.",
          "Sağdaki listeden bir sınıf seçince o sınıfın ve kurum genelinin kayıtları görünür.",
        ],
      },
    ],
    faq: [
      {
        q: "Tatil girmek neden önemli?",
        a: "Tatil günlerinde yoklama ekranı ilgili sınıfların derslerini “tatil” olarak gösterir. Yıllık planlar da konuları tatil haftalarını atlayarak dağıtır.",
      },
      {
        q: "Resmî sınav türü ne işe yarar?",
        a: "LGS, YKS ya da AÖL dönem sınavı gibi kurum dışı sınavları “Tür” alanında “Resmî sınav” seçip “Kimin için” alanını “Tüm kurum” bırakarak girin. En yakın resmî sınava kalan gün Özet’te görünür.",
      },
    ],
    related: [
      { href: "/kurum/takvim/plan", label: "Yıllık ders planı" },
      { href: "/kurum/egitim-yillari", label: "Eğitim yılları" },
    ],
  },
  {
    paths: ["/kurum/takvim/plan", "/kurum/takvim/plan/yeni"],
    title: "Yıllık ders planı",
    purpose: "Her sınıf ve ders için konuları haftalara dağıtır; hangi dersin plana göre geride kaldığını gösterir.",
    video: HELP_VIDEOS.curriculumPlan,
    tasks: [
      {
        title: "Yeni plan hazırlamak",
        steps: [
          "“+ Yeni plan” düğmesine basın ya da tablodaki satırda “Plan oluştur” bağlantısını seçin.",
          "“Sınıf”, “Ders” ve “İlk hafta” alanlarını seçin.",
          "“Müfredattan doldur” düğmesiyle konuları getirin; her satır bir ders haftasıdır, tatil haftaları araya kendiliğinden girer.",
          "Süreyi − + ile, sırayı ↑ ↓ ile değiştirin; “aynı hf” konuyu öncekiyle aynı haftaya alır.",
          "“Planı oluştur” düğmesine basın.",
        ],
      },
      {
        title: "Geride kalan dersleri bulmak",
        steps: [
          "Üstten eğitim yılını ve gerekirse sınıfı seçin.",
          "“Durum” sütununda “hafta geride” yazan satırlarda “Aç” bağlantısıyla konu takibine geçin.",
        ],
      },
    ],
    faq: [
      {
        q: "Konuları metin olarak yazabilir miyim?",
        a: "Evet, “Metin” sekmesinde. Her satıra bir konu yazın; birkaç hafta sürecekse sonuna | ve hafta sayısını ekleyin (Üslü Sayılar | 3). # ile başlayan satır ünite başlığıdır, + ile başlayan konu önceki konuyla aynı haftaya düşer. Excel'den iki sütun da yapıştırabilirsiniz.",
      },
      {
        q: "Plan hangi müfredata bağlanır?",
        a: "Sınıfın düzeyine uyan müfredata; bağlı müfredat “Konular” başlığının yanında yazar. Birden çok müfredat uyuyorsa (8. sınıf ve LGS gibi) “Müfredattan doldur”da seçtiğiniz müfredata bağlanır.",
      },
      {
        q: "Konular elle yazılınca ne olur?",
        a: "Plan çalışır, ancak müfredatta karşılığı olmayan konular müfredat takibinde sayılmaz. Önce Müfredat sayfasında konu listesini girmeniz önerilir.",
      },
    ],
    related: [
      { href: "/kurum/takvim/plan/haftalik", label: "Haftalık planı içe aktar" },
      { href: "/kurum/mufredat", label: "Müfredat" },
      { href: "/kurum/takvim", label: "Yıllık takvim" },
      { href: "/kurum/ders-programi", label: "Ders programı" },
    ],
  },
  {
    paths: ["/kurum/takvim/plan/[id]"],
    title: "Konu takibi",
    purpose: "Bir sınıfın bir dersteki yıllık planı: hangi konunun işlendiği, hangisinin geciktiği ve konulara bağlı ölçme sonuçları.",
    tasks: [
      {
        title: "Konuyu işlendi olarak işaretlemek",
        steps: [
          "Konular genelde yoklama alınırken işaretlenir; buradan da işaretleyebilirsiniz.",
          "Konunun yanındaki kutuya tıklayın; işaret hemen kaydedilir.",
          "“Gecikenler” ya da “İşlenmeyenler” süzgeciyle eksik konuları listeleyin.",
          "Yoklamada yazılan, planda olmayan konular alttaki “Plan dışı işlenenler” listesindedir; ilerlemeye sayılmaz.",
        ],
      },
      {
        title: "Planı değiştirmek",
        steps: [
          "“Düzenle” düğmesine basın.",
          "Konuların süresini ya da sırasını, ya da “İlk hafta” alanını değiştirip “Kaydet” düğmesine basın.",
        ],
      },
      {
        title: "Planı başka sınıflara kopyalamak",
        steps: [
          "Başlıktaki ⋯ menüsünden “Diğer sınıflara kopyala”yı seçin.",
          "Sınıfları seçip “Kopyala” düğmesine basın; zaten planı olan sınıflar atlanır.",
        ],
      },
    ],
    faq: [
      {
        q: "Planı düzenleyince işlendi işaretleri kaybolur mu?",
        a: "Hayır. Konular yeniden dağıtılır, aynı adı taşıyan konuların “işlendi” bilgisi korunur.",
      },
      {
        q: "Kopyalanan planda işaretler gelir mi?",
        a: "Gelmez. Aynı konular, seçilen sınıfların tatillerine göre yeniden dağıtılır.",
      },
      {
        q: "Plan yıl ortasında kuruldu, bütün konular geride görünüyor. Ne yapmalıyım?",
        a: "Hiç işaretlenmemiş planda üstte bir uyarı çıkar. Konular işlendiyse “Bugüne kadarkileri işlendi say”, işlenmediyse “Konuları … haftasından başlat” düğmesine basın. İkisi de “Geri al” ile geri alınır.",
      },
    ],
    related: [
      { href: "/kurum/takvim/plan", label: "Yıllık ders planı" },
      { href: "/kurum/mufredat", label: "Müfredat" },
    ],
  },
  {
    paths: ["/kurum/takvim/plan/haftalik"],
    title: "Haftalık planı içe aktar",
    purpose: "Hafta hafta hazırlanmış bir plan tablosunu, seçtiğiniz sınıflar için yıllık planlara çevirir.",
    tasks: [
      {
        title: "Haftalık tabloyu yüklemek",
        steps: [
          "İlk sütunu hafta tarihi, diğer sütunları ders adları olan tabloyu “Excel / CSV seç” ile seçin ya da yapıştırın.",
          "“2. Önizleme” bölümünde ders adlarını sınıftaki ders adlarıyla aynı yapın.",
          "“3. Sınıflar” bölümünde planın uygulanacağı sınıfları seçin.",
          "“… planı kaydet” düğmesine basın.",
        ],
      },
    ],
    faq: [
      {
        q: "Tablodaki boş hücre ne anlama gelir?",
        a: "Önceki konunun bir hafta daha sürdüğü anlamına gelir. Bütün dersleri boş ya da “izin / tatil” yazan satır izin haftası sayılır.",
      },
      {
        q: "İzin haftalarını takvime eklemeli miyim?",
        a: "Evet, ilgili kutuyu işaretli bırakmanız önerilir; yoksa planın tarihleri kayar.",
      },
    ],
    related: [
      { href: "/kurum/takvim/plan", label: "Yıllık ders planı" },
      { href: "/kurum/dersler", label: "Dersler" },
    ],
  },

  // ——— Kurum yönetimi ———
  {
    paths: ["/kurum/ogrenciler"],
    title: "Öğrenciler",
    purpose: "Kurumdaki bütün öğrencilerin listesi; tek tek ya da Excel ile toplu öğrenci eklenir.",
    video: HELP_VIDEOS.classesStudents,
    tasks: [
      {
        title: "Excel'den toplu yüklemek",
        steps: [
          "“Excel'den yükle” düğmesine basın; isterseniz “⬇ Şablonu indir” ile hazır şablonu alın.",
          "“Excel / CSV seç” ile dosyayı seçin ya da Excel'den kopyalayıp yapıştırıp “Önizle” düğmesine basın.",
          "“2. Önizleme” tablosunda kırmızı satırları ve “yeni” etiketli sınıf adlarını kontrol edin.",
          "“… öğrenciyi yükle” düğmesine basın.",
        ],
      },
      {
        title: "Tek tek öğrenci eklemek",
        steps: [
          "“+ Öğrenci ekle” düğmesine basın.",
          "“Ad”, “Soyad” ve “Sınıf” alanlarını doldurun; numara sırayla gelir.",
          "Arka arkaya girmek için “Kaydet ve yenisini ekle” düğmesini kullanın.",
        ],
      },
      {
        title: "Öğrenci bulmak",
        steps: [
          "Sınıf listesinden bir sınıf seçin ya da ad, soyad veya numara yazın.",
          "“Filtrele” düğmesine basın; öğrencinin adına tıklayınca kartı açılır.",
        ],
      },
    ],
    faq: [
      {
        q: "Excel'de olan bir öğrenciyi yeniden yüklersem ne olur?",
        a: "Aynı numaralı öğrenci yeniden eklenmez, bilgileri güncellenir. Numarası boş satırlara sıradaki numara verilir.",
      },
      {
        q: "Dosyada kurumda olmayan bir sınıf adı varsa?",
        a: "Yükleyince o adla yeni sınıf açılır. Önizlemedeki “Yeni sınıf açılacak” uyarısı yazım hatasıysa dosyayı düzeltin.",
      },
      {
        q: "“Kurum dışı (STS)” ne demek?",
        a: "Yalnızca sınavlara katılan, kurumun öğrencisi olmayan kişilerdir. Öğrenci eklerken ilgili kutu işaretlenerek kaydedilir.",
      },
    ],
    related: [
      { href: "/kurum/siniflar", label: "Sınıflar" },
      { href: "/kurum/egitim-yillari", label: "Eğitim yılları" },
    ],
  },
  {
    paths: ["/kurum/siniflar"],
    title: "Sınıflar",
    purpose: "Kurumdaki sınıf ve şubelerin listesi; öğrenci, ders ve ders programı sınıflara bağlanır.",
    video: HELP_VIDEOS.classesStudents,
    tasks: [
      {
        title: "Sınıf eklemek",
        steps: [
          "“+ Yeni sınıf” düğmesine basın.",
          "“Sınıf / şube adı” (ör. 9-A) ve “Düzey” (ör. 9) alanlarını doldurun.",
          "Birden çok şube için “Kaydet ve yenisini ekle” düğmesini kullanın; düzey korunur.",
        ],
      },
      {
        title: "Sınıfın ayrıntısını açmak",
        steps: [
          "Listede sınıfın adına tıklayın.",
          "Açılan sayfada dersleri, öğrencileri ve etüt mesulünü düzenleyin.",
        ],
      },
    ],
    faq: [
      {
        q: "Sınıfı neden silemiyorum?",
        a: "“Sil” yalnızca öğrencisi ve ek üyesi olmayan sınıflarda görünür. Önce öğrencileri başka sınıfa alın.",
      },
      {
        q: "Geçmişi olan bir sınıf silinince ne olur?",
        a: "Yoklama, ödev, plan ya da notu olan sınıf silinmez, arşivlenir ve raporlarda görünmeye devam eder. Listenin altındaki “Arşiv” bölümünden “Geri al” ile geri getirebilirsiniz.",
      },
      {
        q: "“Düzey” ne işe yarar?",
        a: "Aynı düzeydeki sınıflar müfredatı ve karşılaştırmaları paylaşır.",
      },
    ],
    related: [
      { href: "/kurum/ogrenciler", label: "Öğrenciler" },
      { href: "/kurum/dersler", label: "Dersler" },
      { href: "/kurum/egitim-yillari", label: "Eğitim yılları" },
    ],
  },
  {
    paths: ["/kurum/siniflar/[id]"],
    title: "Sınıf sayfası",
    purpose: "Bir sınıfın etüt mesulü, dersleri ve öğrencileri; başka sınıftan gelen ek üyeler de buradan eklenir.",
    tasks: [
      {
        title: "Etüt mesulü atamak",
        steps: [
          "Üstteki “Etüt mesulü” listesinden kişiyi seçin; seçim hemen kaydedilir. Bu listeyi yalnız kurum yöneticisi değiştirebilir.",
          "Listede kimse yoksa önce Personel sayfasında etüt mesulü ekleyin.",
        ],
      },
      {
        title: "Başka sınıftan öğrenci eklemek (ek üye)",
        steps: [
          "“Öğrenciler” bölümünde “+ Ek üye ekle” düğmesine basın.",
          "Listeyi ad, numara ya da ana sınıfa göre daraltın; öğrencileri işaretleyin ve “Seçilen … öğrenciyi ekle”ye basın.",
          "Öğrenci ana sınıfında kalır; bu sınıfın derslerine, yoklamasına ve değerlendirmelerine de girer.",
          "Ana sınıfı değiştirmek için öğrenci sayfasında “Öğrenci bilgilerini düzenle” bölümünü kullanın.",
        ],
      },
      {
        title: "Dersleri düzenlemek",
        steps: [
          "“Dersler” bölümündeki “Dersleri düzenle” bağlantısına tıklayın.",
          "Ders ekleme ve değiştirme Dersler sayfasında yapılır.",
        ],
      },
    ],
    faq: [
      {
        q: "Ek üyeyi “Çıkar” ile çıkarırsam ne olur?",
        a: "Öğrenci yalnızca bu sınıftan çıkar; ana sınıfı değişmez.",
      },
      {
        q: "Neden değişiklik yapamıyorum?",
        a: "Etkin olmayan bir eğitim yılının sınıfı yalnızca görüntülenir.",
      },
    ],
    related: [
      { href: "/kurum/siniflar", label: "Sınıflar" },
      { href: "/kurum/dersler", label: "Dersler" },
      { href: "/kurum/ders-programi", label: "Ders programı" },
    ],
  },
  {
    paths: ["/kurum/personel", "/kurum/ogretmenler"],
    title: "Personel",
    purpose: "Öğretmenler kişisel giriş linkiyle şifresiz girer; etüt mesulleri e-posta ve şifreyle kurum paneline girer.",
    video: HELP_VIDEOS.teachers,
    tasks: [
      {
        title: "Eklemek, düzenlemek, kaldırmak",
        steps: [
          "“Öğretmenler” sekmesinde “+ Öğretmen ekle” düğmesine basın; “Ad Soyad”ı yazın (“Branş” isteğe bağlı) ve kaydedin.",
          "Etüt mesulü için “Etüt mesulleri” sekmesinde “+ Etüt mesulü ekle” ile sorumlu olduğu sınıfları seçin.",
          "Rolü ya da bilgileri değiştirmek için satırdaki “Düzenle”yi kullanın. Etüt mesulü öğretmen yapılırsa hesabı kapanır.",
          "Kaldırmak için “Sil” düğmesine basın; programdaki saatleri de kaldırılır.",
        ],
      },
      {
        title: "Giriş linkini göndermek",
        steps: [
          "Öğretmenin satırındaki “Giriş linki” sütununda “Link oluştur” düğmesine basın.",
          "“WhatsApp” ile hazır mesajı gönderin ya da “Kopyala” ile linki alıp kendiniz iletin.",
          "Kişi linke dokununca şifresiz olarak kendi ekranına girer; “Son giriş” tarihi burada görünür.",
        ],
      },
      {
        title: "Etüt mesulüne hesap açmak",
        steps: [
          "“Etüt mesulleri” sekmesinde kişinin “Hesap” sütunundaki “Hesap aç” düğmesine basın.",
          "E-postasını yazıp “Hesap aç” deyin; davet bağlantısını “Kopyala” ya da “WhatsApp” ile gönderin.",
          "Kişi bağlantıyı açıp şifresini belirler ve kurum paneline girer. Bağlantı 7 gün geçerlidir, bir kez kullanılır.",
          "Şifresini unutursa “Şifre sıfırlama bağlantısı” ile yenisini gönderin.",
        ],
      },
    ],
    faq: [
      {
        q: "Link başkasının eline geçti ya da telefon değişti, ne yapmalıyım?",
        a: "“Yenile” ile yeni link oluşturup kişiye gönderin; eski link artık çalışmaz. “Kaldır” ise linki siler ve açık oturumu kapatır.",
      },
      {
        q: "Etüt mesulü panelde neleri göremez?",
        a: "Personel, Eğitim yılları, Müfredat, ders kataloğu ve kurum ayarları (başarı skoru ağırlıkları, kurulum rehberi) yalnız kurum yöneticisindedir. Geri kalan her şeyi kullanır; kendi dersleri Özet'te “Derslerim” başlığında görünür.",
      },
      {
        q: "Yoklama almış bir öğretmeni silince ne olur?",
        a: "Silinmez, arşivlenir ve geçmiş kayıtlar korunur. Listenin altındaki “Arşiv” bölümünden geri alınca giriş linkini yeniden oluşturmanız gerekir.",
      },
    ],
    related: [
      { href: "/kurum/ders-programi", label: "Ders programı" },
      { href: "/kurum/dersler", label: "Dersler" },
      { href: "/kurum/siniflar", label: "Sınıflar" },
    ],
  },
  {
    paths: ["/kurum/dersler"],
    title: "Dersler",
    purpose: "Her sınıfın derslerinin açıldığı yer; ders programı, yoklama, sözlü / yazılı, ödev ve plan bu derslerden seçilir.",
    tasks: [
      {
        title: "Sınıfa ders eklemek",
        steps: [
          "“+ Ders ekle” düğmesine basın.",
          "“Sınıf” bölümünden bir ya da birkaç sınıf seçin; ders her birine ayrı eklenir.",
          "“Ders adı”, “Tür” ve “Sorumlu” alanlarını doldurup “Kaydet” düğmesine basın.",
          "Açık lisede kısa yol: sınıfı seçin, “AÖL derslerinden ekle” ile öğrencilerin aldığı dersleri işaretleyin.",
        ],
      },
      {
        title: "Dersi düzenlemek ya da silmek",
        steps: [
          "Listede derse tıklayın; “Dersi düzenle” paneli açılır.",
          "Sorumlu öğretmeni ya da türü değiştirip “Kaydet” düğmesine basın.",
          "Kaldırmak için “Dersi sil” düğmesini kullanın.",
        ],
      },
      {
        title: "Ders adını her yerde düzeltmek",
        steps: [
          "“Ders kataloğu” sekmesine geçin ve dersin satırına tıklayın.",
          "“Ad” ya da “Kod” alanını düzeltip “Kaydet” düğmesine basın; yeni ad her yere yansır.",
        ],
      },
    ],
    faq: [
      {
        q: "Dersi neden silemiyorum?",
        a: "Ders programında saati olan ders silinmez; önce programdan kaldırın. Sözlü / yazılı notu olan ders silinmez, arşivlenir.",
      },
      {
        q: "“Sorumlu” ne işe yarar?",
        a: "Ders programına saat eklerken öğretmen buradan gelir. Öğretmen de kendi ekranında bu dersleri görür.",
      },
      {
        q: "“Başka kurumda alınıyor” ne demek?",
        a: "Öğrencinin dışarıda aldığı derstir; bilgilerini sorumlusu (genelde etüt mesulü) girer.",
      },
    ],
    related: [
      { href: "/kurum/ders-programi", label: "Ders programı" },
      { href: "/kurum/siniflar", label: "Sınıflar" },
      { href: "/kurum/mufredat", label: "Müfredat" },
    ],
  },
  {
    paths: ["/kurum/egitim-yillari"],
    title: "Eğitim yılları",
    purpose: "Yeni eğitim yılını açar; sınıfları hazırlar, öğrencileri yeni sınıflarına yerleştirir ve yılı etkinleştirir.",
    tasks: [
      {
        title: "Yeni yılı açmak",
        steps: [
          "“Yeni eğitim yılı” bölümünde başlangıç yılını ve tarihleri kontrol edin.",
          "“Yılı oluştur” düğmesine basın, ardından “Sınıfları aç” ile yeni yılın sınıflarını ekleyin.",
        ],
      },
      {
        title: "Öğrencileri yeni sınıflara yerleştirmek",
        steps: [
          "Soldaki listeden yeni yılı seçin.",
          "“Öğrenci aktarım önizlemesi” bölümünde her öğrenci için “Yeni ana sınıf” seçin.",
          "Gerekirse “Ek gruplar” bölümünden ek sınıfları işaretleyin.",
          "“Yerleşimleri kaydet” düğmesine basın.",
        ],
      },
      {
        title: "Yeni yıla geçmek",
        steps: [
          "İsterseniz “Program ve plan şablonlarını kopyala” ile eski sınıfın programını yeni sınıfa alın.",
          "Hazır olunca “Yılı etkinleştir” düğmesine basıp onaylayın.",
        ],
      },
    ],
    faq: [
      {
        q: "Ana sınıf seçilmeyen öğrenciye ne olur?",
        a: "Ana sınıfı ve ek grubu boş kalan öğrenci aktarım dışında kalır.",
      },
      {
        q: "Düğmeleri neden göremiyorum?",
        a: "Yıl açma, aktarım ve etkinleştirme yalnızca kurum hesabıyla yapılır.",
      },
      {
        q: "Dönemler ne işe yarar?",
        a: "Yılın dönemlerini (dahili derste devreleri) ad ve tarihleriyle girin. Özet başlığı dönemin kaçıncı ders haftasında olunduğunu gösterir; kurum geneli tatil haftaları sayılmaz.",
      },
    ],
    related: [
      { href: "/kurum/siniflar", label: "Sınıflar" },
      { href: "/kurum/ogrenciler", label: "Öğrenciler" },
      { href: "/kurum/takvim", label: "Yıllık takvim" },
    ],
  },
  {
    paths: ["/kurum/mufredat"],
    title: "Müfredat",
    purpose: "Ders ve düzeye göre ünite, konu ve kazanımlar; yıllık plan, soru havuzu ve denemeler bu konu adlarını kullanır.",
    video: HELP_VIDEOS.curriculumPlan,
    tasks: [
      {
        title: "Excel veya Markdown’dan müfredat yüklemek",
        steps: [
          "“Aktar” menüsünden “Boş şablon indir”i seçip Ders, Düzey ve Konu sütunlarını doldurun.",
          "“Aktar” menüsünden “Excel'den yükle”yi seçip “Dosya seç (.xlsx, .csv)” ile dosyayı seçin.",
          "Markdown için “Aktar” menüsünden “Markdown’dan yükle”yi seçin. Tabloyu ders ve seviye başlığıyla yapıştırın veya .md dosyası seçin.",
          "Önizlemeyi kontrol edin. Müfredat zaten varsa değiştirme ya da sonuna ekleme seçeneğini belirleyip “İçe aktar”a basın.",
        ],
      },
      {
        title: "Elle müfredat girmek",
        steps: [
          "“+ Müfredat ekle” düğmesine basın.",
          "“Ders” ve “Düzey” seçin; her satıra ünite, konu ve süreyi yazın.",
          "Satır eklemek için “+ Konu ekle”, bitirince “Kaydet” düğmesine basın.",
        ],
      },
      {
        title: "Konuların durumunu izlemek",
        steps: [
          "Ders veya seviye arayarak bir müfredat seçin. Telefonda listeyi “Müfredat seç” düğmesi açar.",
          "“Konular” sekmesi ünite ve kazanımları gösterir. Değişiklik yapmak için “Konuları düzenle”ye basın.",
          "“Sınıf takibi” sekmesinde ilerlemeyi görün. Bir konuyu işlendi olarak işaretlemek için sınıfın satırındaki “Planı aç” bağlantısını kullanın.",
          "Değerlendirme, soru havuzu ve deneme bilgileri için “Konu bazında takip” bölümünü açın.",
        ],
      },
    ],
    faq: [
      {
        q: "“Dosyadakiyle değiştir” işlendi işaretlerini siler mi?",
        a: "Hayır. Adı aynı kalan konular korunur; yalnızca dosyada olmayan konular silinir.",
      },
      {
        q: "Müfredat neden hiçbir sınıfla eşleşmiyor?",
        a: "Ders adı Dersler'deki adla aynı olmalı ve sınıfın düzeyi müfredatın düzeyine uymalıdır.",
      },
      {
        q: "Müfredattan yıllık planı nasıl oluştururum?",
        a: "Müfredatı seçip “Sınıf takibi” sekmesinde “Yıllık plan oluştur”a basın. Planı olmayan sınıflar işaretli gelir; “İlk hafta”yı seçip “Planı oluştur” deyin. Konular müfredattaki sırayla haftalara dağıtılır, tatil haftaları atlanır.",
      },
    ],
    related: [
      { href: "/kurum/takvim/plan", label: "Yıllık ders planı" },
      { href: "/kurum/dersler", label: "Dersler" },
      { href: "/kurum/soru-havuzu", label: "Soru havuzu" },
    ],
  },

  // ——— Öğretmen ekranları (telefon) ———
  {
    paths: ["/ogretmen"],
    title: "Bugün",
    purpose: "Günün dersleriniz ve hangisinde yoklama ya da konu girişi beklediği.",
    video: HELP_VIDEOS.attendance,
    tasks: [
      {
        title: "Derse girmek",
        steps: [
          "Listede dersin üstüne dokunun.",
          "Açılan ekranda konuyu işaretleyin ve yoklamayı kaydedin.",
        ],
      },
      {
        title: "Eksik girişleri tamamlamak",
        steps: [
          "Üstteki sarı “eksik giriş” satırında “Göster” yazısına dokunun.",
          "Listeden derse “Gir ›” ile geçin ve yoklamayı kaydedin.",
        ],
      },
      {
        title: "Başka bir güne bakmak",
        steps: [
          "‹ ve › düğmeleriyle önceki ya da sonraki güne geçin.",
          "“Bugüne dön” ile bugüne dönün.",
        ],
      },
    ],
    faq: [
      {
        q: "Dersim listede yok, ne yapmalıyım?",
        a: "Ders programınızı kurum yöneticisi girer. Eksik ya da yanlış ders için yöneticinize haber verin.",
      },
    ],
    related: [{ href: "/ogretmen/degerlendirme", label: "Sözlü ve yazılı" }],
  },
  {
    paths: ["/ogretmen/ders"],
    title: "Ders ekranı",
    purpose: "Bir dersin bütün girişleri tek ekranda: işlenen konu, yoklama, sözlü / yazılı ve ödev.",
    video: HELP_VIDEOS.attendance,
    tasks: [
      {
        title: "Yoklama almak",
        steps: [
          "Herkes “Geldi” sayılır; gelmeyen öğrencinin adına dokunun.",
          "Geç kalan ya da izinli öğrencide “Geç” veya “İzinli” düğmesine dokunun. Geç kalan öğrenci için gecikme süresini dakika olarak girebilirsiniz.",
          "Alttaki “Kaydet” düğmesine dokunun; günün derslerine dönersiniz.",
        ],
      },
      {
        title: "İşlenen konuyu işaretlemek",
        steps: [
          "“Bu derste işlenen konu” bölümünde konunun kutusuna dokunun.",
          "İşaret hemen kaydedilir; yanlışsa yeniden dokunup kaldırın.",
          "Listede olmayan bir konu işlediyseniz “+ Başka konu işlendi” bağlantısına dokunup konuyu yazın. Planda varsa listeden seçin; yoksa “Ekle”ye dokunun.",
        ],
      },
      {
        title: "Sözlü yapmak ya da ödev vermek",
        steps: [
          "Sözlü / yazılı için “+ Başlat” düğmesine dokunun.",
          "Ödev için “+ Ödev ver” düğmesine dokunun.",
        ],
      },
    ],
    faq: [
      {
        q: "Yoklamayı sonradan düzeltebilir miyim?",
        a: "Evet. Dersi yeniden açın, düzeltip “Kaydet” düğmesine dokunun.",
      },
    ],
    related: [
      { href: "/ogretmen", label: "Bugün" },
      { href: "/ogretmen/degerlendirme", label: "Sözlü ve yazılı" },
    ],
  },
  {
    paths: ["/ogretmen/degerlendirme", "/ogretmen/degerlendirme/yeni"],
    title: "Sözlü ve yazılı",
    purpose: "Derslerinizde sözlü, yazılı ya da uygulama değerlendirmesi başlatır; son değerlendirmelerinizi listeler.",
    video: HELP_VIDEOS.grades,
    tasks: [
      {
        title: "Değerlendirme başlatmak",
        steps: [
          "Ders listesinde derse dokunun.",
          "“Tür” seçin: “Sözlü”, “Yazılı” ya da “Uygulama / proje”.",
          "“Puan cetveli” seçin; isterseniz “Plan konusu” ve “Başlık” girin.",
          "“Başlat ve puan gir” düğmesine dokunun.",
        ],
      },
      {
        title: "Eski bir değerlendirmeye dönmek",
        steps: [
          "“Son değerlendirmeler” listesinde değerlendirmeye dokunun.",
          "Eksik puanları girin ya da düzeltin.",
        ],
      },
    ],
    faq: [
      {
        q: "“Henüz puan cetveli yok” yazıyor, ne yapmalıyım?",
        a: "Puan cetvellerini kurum yöneticisi ekler. Yöneticinize haber verin.",
      },
      {
        q: "Dersim listede yok.",
        a: "Burada size atanmış dersler görünür. Eksik ders için yöneticinize haber verin.",
      },
    ],
    related: [{ href: "/ogretmen", label: "Bugün" }],
  },
  {
    paths: ["/ogretmen/degerlendirme/[id]"],
    title: "Puan girişi",
    purpose: "Bir değerlendirmede öğrenci öğrenci puan girersiniz.",
    video: HELP_VIDEOS.grades,
    tasks: [
      {
        title: "Puan girmek",
        steps: [
          "Listede öğrencinin adına dokunun.",
          "Her ölçüt için puan düğmesine dokunun ya da sayıyı yazın.",
          "“Kaydet ve sonraki” düğmesine dokunun; sıradaki öğrenci açılır.",
        ],
      },
      {
        title: "Gelmeyeni işaretlemek",
        steps: [
          "Öğrencinin adına dokunun.",
          "“Gelmedi” düğmesine dokunun.",
        ],
      },
      {
        title: "Kâğıt cetvelden okutmak",
        steps: [
          "“Formu okut” düğmesine dokunun.",
          "Doldurulmuş cetvelin fotoğrafını çekip puanları kontrol edin.",
        ],
      },
    ],
    faq: [
      {
        q: "Yanlış puanı nasıl silerim?",
        a: "Öğrenciye dokunup “Puanı sil” bağlantısını kullanın.",
      },
      {
        q: "Değerlendirmeyi nasıl silerim?",
        a: "Alttaki “…” düğmesine dokunup “Değerlendirmeyi sil” seçin. Girilmiş bütün puanlar da silinir.",
      },
    ],
    related: [{ href: "/ogretmen/degerlendirme", label: "Sözlü ve yazılı" }],
  },
  {
    paths: ["/ogretmen/degerlendirme/[id]/okut", "/ogretmen/degerlendirme/[id]/form"],
    title: "Formu okut",
    purpose: "Kâğıda basılan puan cetvelini doldurup fotoğrafını çekerek puanları toplu girersiniz.",
    tasks: [
      {
        title: "Cetveli yazdırmak",
        steps: [
          "“Okutulabilir cetvel” düğmesine dokunun.",
          "Açılan sayfada “Yazdır” düğmesine dokunun ve kâğıda puanları yazın.",
        ],
      },
      {
        title: "Doldurulan cetveli okutmak",
        steps: [
          "Sayfayı düz bir zemine koyun; dört köşesi görünecek şekilde “Fotoğraf çek” düğmesine dokunun.",
          "“Puanları kontrol et” bölümünde sarı kutuları kâğıtla karşılaştırın.",
          "“Seçilen puanları kaydet” düğmesine dokunun.",
        ],
      },
    ],
    faq: [
      {
        q: "Önceden girdiğim puanlar değişir mi?",
        a: "Hayır. Kayıtlı puanı olan öğrencide “Puan kayıtlı” yazar; mevcut puanlar ve notlar korunur.",
      },
    ],
    related: [{ href: "/ogretmen/degerlendirme", label: "Sözlü ve yazılı" }],
  },
  {
    paths: ["/ogretmen/odev/yeni"],
    title: "Ödev ver",
    purpose: "Dersteki sınıfa ödev verirsiniz; ödev sınıftaki öğrencilere atanır.",
    tasks: [
      {
        title: "Ödev vermek",
        steps: [
          "“Başlık” yazın; isterseniz “Açıklama” ve “Yapılacaklar” ekleyin (her satır bir madde).",
          "“Teslim tarihi” seçin.",
          "“Ödevi ver” düğmesine dokunun.",
        ],
      },
    ],
    related: [{ href: "/ogretmen", label: "Bugün" }],
  },
  {
    paths: ["/ogretmen/odev/[id]"],
    title: "Ödev kontrolü",
    purpose: "Teslim günü kimin ödevi yaptığını işaretlersiniz.",
    tasks: [
      {
        title: "Ödevi kontrol etmek",
        steps: [
          "Her öğrenci için “Yaptı”, “Eksik” ya da “Yapmadı” düğmesine dokunun.",
          "Çoğu yaptıysa önce “✓ Tümünü “Yaptı” işaretle” ile hepsini işaretleyin, sonra yapmayanları değiştirin.",
          "Gerekirse “Not ekle…” alanına kısa not yazın.",
        ],
      },
      {
        title: "İşi sonraki haftaya devam ettirmek",
        steps: [
          "Yapılacaklar listesi varsa bitirilen maddeleri işaretleyin.",
          "“Tarih ver”e dokunup yeni tarihi seçin, sonra “Devam ettir” düğmesine dokunun.",
        ],
      },
    ],
    faq: [
      {
        q: "Kaydet düğmesi nerede?",
        a: "Gerek yok; her değişiklik anında kaydedilir.",
      },
      {
        q: "Ezber parçasında düğmeler neden farklı?",
        a: "Ezber parçasında durumlar “Verdi”, “Eksik”, “Veremedi” ve “Dinlenmedi” diye okunur.",
      },
    ],
    related: [{ href: "/ogretmen", label: "Bugün" }],
  },
  {
    paths: ["/ogretmen/ezber"],
    title: "Ezber çizelgesi",
    purpose: "Girdiğiniz grupların ezber parçalarını ve her öğrencinin parçayı verip vermediğini gösterir; teslimi geçmiş, verilmemiş parça gecikmiştir.",
    tasks: [
      {
        title: "Dinleyip işaretlemek",
        steps: [
          "Üstten grubu seçin.",
          "Öğrencinin satırında parçanın hücresine dokunun: her dokunuş sırayla “Verdi”, “Eksik”, “Veremedi”, “Dinlenmedi” yapar.",
          "Değişiklik anında kaydedilir; not için parça adına dokunun.",
        ],
      },
      {
        title: "Parça eklemek",
        steps: [
          "“+ Parça ekle” düğmesine dokunun, dersi seçin.",
          "İsterseniz “Plan konusu”ndan seçin; parça adı ve teslim günü dolar. “Parçayı ekle” ile kaydedin.",
        ],
      },
    ],
    faq: [
      {
        q: "Öğrenci parçayı sonradan verirse?",
        a: "Hücreyi “Verdi” yapın; gecikme kalkar ve veliye “Verdi” görünür.",
      },
    ],
    related: [{ href: "/ogretmen", label: "Bugün" }],
  },
  {
    paths: ["/ogretmen/kanaat"],
    title: "Dönem kanaat görüşleri",
    purpose: "Kendi derslerinize kayıtlı öğrencilerin dönem karnesinde çıkacak ders öğretmeni görüşlerini yazmanızı sağlar.",
    tasks: [
      {
        title: "Görüş yazmak",
        steps: [
          "Üstten dersi ve dönemi seçin.",
          "Öğrencinin o dersteki notlarına bakarak görüş alanını doldurun.",
          "Alandan çıktığınızda görüş otomatik kaydedilir.",
        ],
      },
    ],
    faq: [
      {
        q: "Görüşüm karnede hangi başlıkla çıkar?",
        a: "Dersinizin adıyla (“<Ders> Öğretmeni Görüşü”) dönem karnesinde görünür.",
      },
    ],
    related: [
      { href: "/ogretmen", label: "Bugün" },
      { href: "/ogretmen/degerlendirme", label: "Sözlü ve yazılı" },
    ],
  },
];
