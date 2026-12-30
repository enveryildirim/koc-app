# Kroki: kim, nerede, ne yapar

Bu dosya ürünü anlatır: hangi kayıt nerede oluşur, nerede kullanılır, hangi rol neyi yapabilir. Kodun yapısı için [ARCHITECTURE.md](ARCHITECTURE.md), geçmiş kararlar için [PROJECT_MEMORY.md](PROJECT_MEMORY.md).

**Kural:** Bir ekran ya da kayıt akışı değişince bu dosya da aynı commit'te güncellenir. ⚠ işareti bilinen tutarsızlıktır; koddaki karşılığı [notes/yonetim-duzenleme-plani.md](notes/yonetim-duzenleme-plani.md) dosyasındadır (U1… numaraları).

Son güncelleme: 22 Aralık 2026.

---

## Ürün tasarım ilkeleri

**Takip, eğitim işinin bir parçasıdır.** DersTakip, kurumun öğrencileri, öğretmenleri, dersleri ve eğitimdeki ilerlemeyi düzenli olarak izlemesini ve gerektiğinde zamanında destek vermesini kolaylaştırır. Bu takibi sürdürebilmek için öğretmenin ve yöneticinin veri girişi, karar verme ve tekrar eden işlem yükünü düşük tutarız.

- **Veriyi günlük işin içinde topla.** Ders, sınıf, öğrenci listesi ve plan gibi bilinen bilgileri ekrana hazır getir. Bilgiyi oluştuğu yerde bir kez kaydet ve yetkili diğer ekranlarda aynı kaydı kullan. Çok sayıda benzer kayıt varsa toplu işlem veya içe aktarma sun. Her zorunlu alanın hangi kararı, geri bildirimi veya sonraki adımı desteklediği belli olsun.
- **Kullanıcıyı yaptığı iş üzerinden yönlendir.** Sık yapılan işlemleri görünür ve hızlı tut. Geçmişi, ayrıntılı analizleri ve seyrek kullanılan seçenekleri ihtiyaç anında açılabilir kıl (kademeli gösterim). İlgili bir ekrana geçerken mümkün olduğunda öğrenci, sınıf, ders ve dönem bağlamını koru.
- **Takip sonucunu bir sonraki adıma bağla.** Her rol kendi sorumluluk alanında neyin dikkat istediğini, nedenini ve yapabileceği ilk işi görebilsin. Dikkat gerektiren durumları öne çıkar ve kullanılan kaydın ayrıntısına erişim sağla. Böylece veri girişi bir geri bildirim döngüsüne dönüşür.
- **Eksik kaydı açıkça göster.** Yoklamanın henüz alınmamış olması, öğrencinin devamsız olduğunun kaydedilmesi ve dersin yapılmaması farklı durumlardır. Bir konunun işlenmiş olmasıyla öğrencinin o kazanımdaki ilerlemesi de ayrı bilgilerdir. Özet ve raporlar bu anlamları korur.
- **Görevin tamamını değerlendir.** Ekranın yanıt süresinin yanında kullanıcının işi bitirme süresine, elle girdiği bilgiye, tekrar eden adımlara ve hata sonrası düzeltmenin kolaylığına bak. Günlük kullanımda biriken küçük yükleri de hesaba kat.

Öğretmen ders ekranında yoklama alabilir ve o derste işlenen konuyu işaretleyebilir. İşlenen konu kaydı yıllık planın konu takibinde de kullanılır. Ders ekranı öğretmenin işine göre ilgili işlemleri bir araya getirir. Kayıtların sahipliği ve modüllerin nasıl birlikte çalıştığı [mimari belgede](ARCHITECTURE.md#kullanıcı-akışları-ve-modül-sorumlulukları) açıklanır.

---

## 1. Roller

| Rol | Nasıl girer | Nereye gider | Ne yapabilir |
|---|---|---|---|
| **Yönetici** (kurum hesabı) | `/giris`: e-posta + şifre (`/kayit` ile açılır) | `/kurum` (yönetim paneli) | Her şey |
| **Etüt mesulü** | Kişisel link `/o/<anahtar>` | `/ogretmen` + `/kurum` | Yöneticinin yaptığı her şey + öğretmen ekranı. Takip'te varsayılan kapsamı kendi sınıflarıdır |
| **Öğretmen** | Kişisel link `/o/<anahtar>` | Yalnızca `/ogretmen` | Kendi derslerinin yoklaması, işlenen konu, sözlü/yazılı, ödev |
| **Veli** | Öğrenciye özel link `/veli/<anahtar>` | Veli karnesi (salt okunur) | Görüntüleme |

- Kurumda tek yönetici hesabı vardır (Personel → Yönetici sekmesinde görünür). Etüt mesulü ve öğretmen, Personel sayfasındaki kayıtlardır (`Teacher.role`). Öğrenciler ayrı sayfadadır.
- Kişisel link yenilenir ya da kaldırılırsa açık oturumlar kapanır.
- Bir tarayıcıda tek oturum açık kalır.

---

## 2. Kayıtlar

Sütunlar: **Oluşur** = kaydın doğduğu yer; **Düzenlenir**; **Kullanılır** = kaydın seçildiği ya da gösterildiği yerler; **Kim** = yazma yetkisi.

### Eğitim yılı (`AcademicYear`)

Yönetim → **Eğitim yılları** bölümünde kurum hesabı yeni yılı ve tarih aralığını açar. Yeni yılın sınıfları oluşturulunca öğrenci aktarım önizlemesinde ana sınıf ve ek gruplar düzenlenir. Yönetici yerleşimleri kaydeder ve yılı etkinleştirir. Program ve yıllık plan şablonları sınıf bazında kopyalanabilir. Deneme ve Analiz ekranları eğitim yılına göre süzülebilir.

**Taslağı sil** işlemi, sınıfı ve aktarım kararı bulunmayan taslak yıllarda kurum hesabına açıktır.

### Sınıf (`Classroom`)
| | |
|---|---|
| Oluşur | Yönetim → **Sınıflar** → "+ Yeni sınıf" (yan panel; "Kaydet ve yenisini ekle" ile arka arkaya) |
| Ayrıca oluşur | Öğrenciler → Excel'den yükle: dosyadaki sınıf adı yoksa sınıf açılır; önizleme "Yeni sınıf açılacak: …" diye önceden uyarır |
| Düzenlenir | Sınıf sayfası `/kurum/siniflar/[id]`: ad, düzey, etüt mesulü, ek üyeler |
| Kullanılır | Öğrenci, Ders, Ders programı, Yoklama, Ödev, Yıllık plan, Takvim etkinliği, Takip, Analiz |
| Kim | Yönetici, etüt mesulü |
| Kod | `modules/enrollment/internal/classrooms.ts` · `ui/ClassManager.tsx` |

Düzey serbest metindir (9, 10, Seviye-2…). Aynı düzeydeki sınıfların planları varsayılan olarak aynı müfredata bağlanır. Takvim veya başka geçmiş kaydı olan boş sınıf kaldırıldığında arşivlenir.

### Öğrenci (`Student`, `ClassMember`)
| | |
|---|---|
| Oluşur | Yönetim → **Öğrenciler** → "+ Öğrenci ekle" (yan panel, `?new=1`; "Kaydet ve yenisini ekle", Enter) ya da "Excel'den yükle" (listenin üstünde, `?upload=1`). Eklenenler listede yeşil (`?added=`) |
| Düzenlenir | Öğrenci profili `/kurum/ogrenciler/[id]` |
| Ek sınıf üyeliği | Sınıf sayfası → "+ Başka sınıftan ekle" (ör. ana sınıfı 10-A olan öğrencinin katıldığı bir ders grubu) |
| Kullanılır | Yoklama, Sözlü/yazılı, Ödev, Deneme sonuçları (öğrenci no ile eşleşir), Veli karnesi, Takip |
| Kim | Yönetici, etüt mesulü |
| Kod | `modules/enrollment/internal/students.ts` · `ui/StudentForm.tsx` · `ui/ImportStudents.tsx` |

Öğrenci no 1–6 hanedir (optik formda 6 hane var) ve kurumda tektir. Formda sıradaki numara (en büyük + 1) yazılı gelir, değiştirilebilir; Excel'de Numara boşsa sırayla verilir.

### Öğretmen / etüt mesulü (`Teacher`) ve kişisel link (`AccessLink`)
| | |
|---|---|
| Oluşur | Yönetim → **Personel** → Öğretmenler sekmesi "+ Öğretmen ekle" (ad, branş) · Etüt mesulleri sekmesi "+ Etüt mesulü ekle" (ad, sorumlu olduğu sınıflar). Yan panel, `?new=1` |
| Düzenlenir | Aynı sayfa → Düzenle (yan panel): ad, rol, branş / sınıflar; silme. Rol değişince kişi öbür sekmeye geçer, link korunur; öğretmene dönen mesulün sınıfları boşa çıkar |
| Link | Aynı sayfa → "Giriş linki": oluştur, kopyala, WhatsApp, yenile, kaldır |
| Sınıfın etüt mesulü | Personel → etüt mesulünün sınıfları **ya da** sınıf sayfasındaki "Etüt mesulü" seçimi (ikisi aynı alanı yazar: `Classroom.mentorId`) |
| Kullanılır | Ders sorumlusu, Ders programı, Sınıfın etüt mesulü, Takip → Öğretmenler |
| Kim | Yönetici, etüt mesulü |
| Kod | `modules/schedule/internal/teachers.ts` · `ui/PersonnelManager.tsx` · `app/kurum/personel` · `enrollment > setMentorClasses` · `PUT /api/org/teachers/[id]/classes` · `modules/identity/internal/access.ts` |

Etüt mesulünün branşı yoktur (boş kaydedilir; listelerde "Etüt mesulü" yazar). Telefonda iki satırlık liste; giriş linki satırın içinde.

### Ders kataloğu (`Subject`, `Level`)
Kurumun ders ve düzey listesidir, sınıftan bağımsız. Sınıf dersi, sınıf düzeyi, soru, müfredat, ödev ve yıllık plan buraya kimlikle bağlıdır.

| | |
|---|---|
| Oluşur | Dersler → **Ders kataloğu** → "+ Ders ekle" / "+ Düzey ekle". Ayrıca katalogda olmayan bir ad sınıf dersi, soru, müfredat ya da sınıf düzeyi olarak girilince kendiliğinden açılır (formlar önceden uyarır) |
| Düzenlenir / silinir | Ders kataloğu → satıra tıkla: ad, kod, (derste) tür. **Ad değişince her yere yansır** (sınıf dersleri, program, ödev, plan, soru, müfredat; düzeyde sınıflar, soru, müfredat). Kullanılan kayıt silinmez. Yazılışı aynı sayılan ad başka kayıtta varsa reddedilir |
| Seçilir | Sınıf dersi formu, Müfredat, Soru havuzu (yaz, kes, süzgeç, toplu değiştir), MCP, Sınıflar (düzey önerisi) |
| Kim | Yönetici |
| Kod | `modules/catalog/` · `ui/CatalogAdmin.tsx` · `app/api/org/catalog/*` · `modules/school-administration/server.ts` |

### Ders (`Course`)
Sınıfın dersidir = sınıf + katalog dersi; (sınıf, ders) tektir. Türü: Okul · Mesleki · Dini · Hazırlık · Etüt. "Başka kurumda alınıyor" işaretli olabilir.

| | |
|---|---|
| Oluşur | **Yalnızca** Yönetim → **Dersler** → "+ Ders ekle" (yan panel, `?new=1`). Birden fazla sınıf seçilebilir. Açık lisede sınıf seçiliyken **AÖL derslerinden ekle** (`?period=1`): öğrencilerin bu dönemki dersleri alan öğrenci sayısıyla listelenir, işaretlenenler eklenir. Kendiliğinden eklenen ders yoktur; öğrencinin dönem dersleri ve kredisi etkilenmez |
| Düzenlenir / silinir | Dersler → satıra tıkla (yan panel, `?course=<id>`): ders, tür, sorumlu, dışarıda. Ders değişirse sınıfın dersi başka bir katalog dersine geçer; programdaki satırlar, sınıfın o dersteki ödevleri ve yıllık planı da geçer (yazılışı düzeltmek Ders kataloğu'ndan yapılır). Programda saati olan ders silinmez |
| Görüntülenir | Sınıf sayfası (salt okunur; ders Dersler'deki paneli açar), ⌘K arama (paneli açar) |
| Seçilir | Ders programı ve ek ders (kimlik ile; sunucu da var olan ders ister), Sözlü/yazılı (kimlik ile), Deneme → derse bağla (kimlik ile), Ödev ve Yıllık plan (sınıfın derslerinden seçilen ad ile), Takip → Dersler (ad ile birleşir) |
| Kim | Yönetici, etüt mesulü |
| Kod | `modules/schedule/internal/courses.ts` · `ui/CourseAdmin.tsx` · `app/kurum/dersler/page.tsx`. `courseIdFor` / `syncCourses` yalnızca derse bağlanmamış eski program satırları için |

### Ders programı satırı (`ScheduleSlot`)
| | |
|---|---|
| Oluşur | Yönetim → **Ders programı** → gün → "+ Saat ekle" (sınıf, **ders listeden**, öğretmen ve tür dersten gelir, **günler çoklu seçilir**, saat). Aynı saat seçilen her güne ayrı satır olarak eklenir; bir günde çakışma varsa hiçbiri kaydedilmez. Ders listede yoksa Dersler'e bağlantı |
| Düzenlenir / silinir | Aynı ekranda derse tıklayınca. Günler, aynı dersin aynı saatte başka günlerdeki satırlarıyla (seri) birlikte gelir: değişiklik seçili günlerin hepsine uygulanır, gün eklemek satır açar, gün çıkarmak o günü siler (uyarıyla). "Sil" yalnızca açılan günü siler. Silinince geçmiş yoklamalar korunur |
| Kullanılır | Yoklama (günün dersleri), Öğretmenin "Bugün" ekranı, Eksik girişler, Takip |
| Kim | Yönetici, etüt mesulü |
| Kod | `modules/schedule/internal/slots.ts` · `validate.ts` · `ui/ScheduleBoard.tsx` |

Çakışma denetimi (`internal/clashes.ts`): aynı ders iki kez ve aynı sınıf / aynı öğretmende kesişen iki grup dersi **kaydedilmez**; etüt / özel ders kesişmesi ve ortak öğrencisi olan iki sınıfın (ek üyeler) aynı saatteki dersleri **uyarı**dır, "Yine de kaydet" ile geçilir. Mevcut çakışmalar sayfanın üstünde listelenir, dersler kırmızı / sarı çerçevelenir.

### Yoklama (`LessonSession`, `Attendance`)

Öğretmen ve kurum ekranlarında “Geç” seçilince aynı öğrenci için isteğe bağlı gecikme süresi açılır. Girilen dakika yoklamayla birlikte kaydedilir. Haftalık takipteki eksik yoklama satırı ilgili dersi doğrudan açar.
| | |
|---|---|
| Oluşur | Öğretmen: `/ogretmen` → derse dokun → yoklama. Yönetici: Giriş → **Yoklama** (programdaki dersler; "Ek ders ekle" ile sınıfın derslerinden biri için ek ders / etüt) |
| Kim | Öğretmen (kendi dersi), etüt mesulü, yönetici |
| Kod | `modules/schedule/internal/attendance.ts` |

### Takvim etkinliği (`CalendarEvent`)
| | |
|---|---|
| Oluşur | Yönetim → **Takvim ve planlar** → "+ Etkinlik" · "Resmî tatilleri ekle" · Haftalık plan içe aktarma (izin haftaları) |
| Kullanılır | Yoklama (tatil günü), Yıllık plan dağıtımı (tatil haftası atlanır), Özet → Önümüzdeki 7 gün |
| Kim | Yönetici, etüt mesulü |
| Kod | `modules/planning/internal/events.ts` |

### Müfredat konusu (`CurriculumTopic`)
(ders adı, düzey) başına konu listesidir. Sınıfa değil düzeye bağlıdır; **ders açmaz**. Bir sınıf, düzeyi uyuyor ve bu adla dersi varsa müfredatı kullanır.

| | |
|---|---|
| Oluşur | Yönetim → **Müfredat** → "+ Müfredat ekle" (ders ve düzey Ders kataloğundan seçilir) · Excel'den yükle (katalogda olmayan ad / düzey uyarılır, aktarılınca kataloğa eklenir) · örnek müfredat |
| Görüntülenir | Set başlığında "Kullanan sınıflar"; eşleşme yoksa sarı uyarı |
| Kullanılır | Yıllık plan şablonu (sınıfın düzeyine uyan setler) ve plan satırlarının bağı (`PlanItem.curriculumTopicId`), Soru havuzu ve deneme kazanımları (kimlik ile), Müfredat → Sınıflarda durum |
| Kim | Yönetici, etüt mesulü |
| Kod | `modules/curriculum/` (`curriculumGradeOptions`, `gradeScope`, `curriculumForClass`) · `app/kurum/mufredat/page.tsx` |

Set güncellenirken benzersiz kazanım kodu plan ve soru bağlantılarını korur. Kodu olmayan eski kayıtlar ünite ve konu adıyla eşlenir. Set kaldırıldığında bağlı plan satırları ve sorular saklanır, kaldırılan kazanımın bağlantısı boşalır.

Düzey seçenekleri: sınıf düzeyleri + 8 varsa LGS, 11 / 12 varsa TYT ve AYT + var olan setlerin düzeyleri.

### Yıllık plan (`LessonPlan`, `PlanItem`)
| | |
|---|---|
| Oluşur | Takvim ve planlar → Yıllık ders planı → "+ Yeni plan" ("Müfredattan doldur", hafta çizelgesi) · "Haftalık planı içe aktar" (CSV) · başka sınıftan kopyala (⋯ menüsü) · Müfredat → "Yıllık plan oluştur" (düzeyin planı olmayan sınıflarına tek adımda) · Müfredat → Sınıflarda durum → "Plan oluştur" |
| Görüntülenir | **Konu takibi** = plan sayfası (`/kurum/takvim/plan/[id]`): durum, işlendiği ders, değerlendirme, deneme; Müfredat → Sınıflarda durum'daki sınıf satırından da açılır |
| İşlendi işareti | Öğretmen ders ekranı / yoklama → "Bu derste işlenen konu" · konu takibi sayfası · hiç işaretlenmemiş planda "Bugüne kadarkileri işlendi say" (geri alınır) |
| Kim | Plan: yönetici, etüt mesulü. İşaret: öğretmen de |
| Kod | `modules/planning/internal/lessonPlans.ts` · `weeklyImport.ts` · `plan.ts` (`parsePlan`, `layoutPlan`) · `reporting/internal/topicTracking.ts` + `reporting/ui/TopicTracking.tsx` |

Derse ad ile bağlı; formda ad sınıfın derslerinden seçilir. Haftalık plan içe aktarmada (CSV) ad tutmazsa uyarı verilir, kayıt yine yapılır.
Plan editörü hafta çizelgesidir (satır = konu + ders haftası + tarih; süre − +, sıra ↑ ↓, "aynı hf", kaldır; tatil haftası araya girer). "Metin" sekmesi aynı planın metnidir ve kayıt biçimi metin kalır (`formatPlan` ↔ `parsePlan`). Plan metninde `# Ünite` satırı ünite başlığıdır; üniteler art arda işlenir (paralel ünite yok, bilinçli olarak basit tutuldu). Plan, doldurulduğu müfredatı saklar. Örneğin 12-A planı AYT'den doldurulursa plan satırları AYT kazanımlarına bağlanır. Doldurulmamışsa bağ sınıf düzeyine göre kendiliğinden kurulur; ayrı "müfredat seti" seçimi yoktur. Bağsız satır konu takibinde "müfredatta yok" görünür. Plan düzenlenince satırlar yerinde güncellenir; işlendi bilgisi, yoklama bağı ve konuya bağlı değerlendirmeler korunur.

### Puan cetveli (`Rubric`)
| | |
|---|---|
| Oluşur | Yönetim → **Puan cetvelleri** → "+ Yeni cetvel" ya da hazır örnekten |
| Kullanılır | Sözlü/yazılı başlatırken seçilir |
| Kim | Yönetici, etüt mesulü (öğretmen ekleyemez) |
| Kod | `modules/assessment/internal/rubrics.ts` · `ui/RubricManager.tsx` |

### Sözlü / yazılı / uygulama (`Assessment`, `AssessmentScore`)
| | |
|---|---|
| Oluşur | Öğretmen: `/ogretmen` → "Sözlü ve yazılı" → ders → "+ Başlat". Yönetici: Giriş → **Sözlü ve yazılı** → Yeni |
| Puan | Telefon ekranı ("Kaydet ve sonraki") · kâğıt form |
| Kim | Öğretmen (kendi dersi), etüt mesulü (sınıfının bütün dersleri, dışarıda alınanlar dahil), yönetici |
| Kod | `modules/assessment/` |

### Ödev (`Homework`, `HomeworkStatus`, `HomeworkItem`, `HomeworkItemCheck`)
| | |
|---|---|
| Oluşur | Giriş → **Ödevler** → Yeni ödev · Öğretmen ders ekranı → "+ Ödev ver" |
| Kime | Bütün sınıf ya da seçilen öğrenciler (`Homework.individual`); öğrenciler sonradan değişmez, yaklaşan teslimi yalnızca onların velisi görür |
| Durum | Yaptı / Eksik / Yapmadı: ödev sayfası, öğretmen ekranı |
| Yapılacaklar | İsteğe bağlı madde listesi; ödev sayfasında öğrenci başına işaretlenir. Durumu değiştirmez, onu hoca verir. Ezberde yok |
| Devam | "Sonraki kontrole devam": seçilen öğrenciler için yeni tarihli, öncekine bağlı ödev (`seriesId`, `round`). Maddeler işaretleriyle geçer, önceki hafta kendi durumuyla kalır ve raporlarda ayrı sayılır. Listede iş güncel kontrolüyle görünür; kendiliğinden devam yoktur |
| Kim | Öğretmen (kendi dersi), etüt mesulü, yönetici |
| Kod | `modules/homework/` |

Derse ad ile bağlı; formda ad sınıfın derslerinden seçilir (öğretmen ekranında dersin kendisi). Yönetici dersi boş bırakabilir.

### Deneme / sınav (`Exam`, `ExamResult`)
| | |
|---|---|
| Oluşur | Giriş → **Denemeler ve optik** → Yeni deneme · Havuzdan sınav (çalışma kâğıdı dahil) · Deneme/karne → **Yanlışlardan tekrar** (`/benzer`: konuya göre gruplu benzer, aynı kazanım ve aynı konu önerileriyle çalışma kâğıdı, deneme veya ikisi birden) |
| Sonuç | Optik form tarama · okuyucu TXT · elle. Kamerada form net ve sabit durunca kendiliğinden çekilir ("Otomatik çek" kapatılabilir); üst üste duran formlarda üstteki alınınca sıradaki de çekilir. Aynı öğrencinin aynı cevaplı ikinci okuması eklenmez; cevaplar farklıysa tek satırda "Hangisi doğru?" sorulur. Liste öğrenciye göredir: formu okutulan sınıfın eksik öğrencileri de görünür ("23 / 30 okutuldu · 7 eksik"), öğrencisi belirsiz formda kâğıttaki ad satırı gösterilir; eksik form kaydetmeyi engellemez. Kaydedilmemiş form varken sayfadan çıkmadan önce uyarılır |
| Anahtar düzeltme | Sonuç kaydedilince bölüm, soru sırası ve kitapçık eşlemesi sabit kalır. Anahtar değişince mevcut sonuçlar yeniden puanlanır. |
| Derse bağlama | Deneme başlığındaki ders listesi (kimlik ile) |
| Kim | Yönetici, etüt mesulü |
| Kod | `modules/exams/` |

### Kurum ve birim (`InstitutionGroup`, `Institution`)
Kurum birimlerin çatısıdır (ör. Örnek Kurum > Örnek Kurum Lise, Örnek Kurum AÖL, Örnek Kurum Dahili). Birim, kurum panelinde bugün "kurum" diye görünen kayıttır: öğrenciler, öğretmenler, raporlar birim içindedir ve birimler birbirinin verisini görmez. Her birimin bir türü vardır: Ortaokul, Örgün lise, Açık lise, Dahili ders. Tür, birimin hangi özellikleri (yetenek) kullandığını belirler. Plan: `notes/kurum-turleri-plani.md`.

| | |
|---|---|
| Oluşur | `/admin` (platform yöneticisi): **Kurum aç** → kurumu seç → **Birim aç** (ad + tür). Kurumun diğer birimlerindeki yöneticiler yeni birime de yönetici olarak eklenir. |
| Hesap şifresi | Şifreyi ilk kez bir birimin daveti belirlediyse hesap başka birime bağlanamaz (o birimin yöneticisi şifreyi biliyor olabilir). `/admin` → **Şifre bağlantısı**: kişi yeni şifresini kendisi belirler, sonra hesap her birime bağlanır. |
| Düzenlenir | `/admin` → birim: ad, tür (açılıp kapanacak özelliklerin önizlemesiyle; veri silinmez), yetenekler, üyelikler. Birim başka kuruma taşınmaz. |
| Kişi aktarılır | Öğrenciler ve Personel → **Başka birimden ekle** (`?copy=1`, yan panel): aynı kurumun, yöneticisi olunan diğer biriminden kişiler seçilip bu birime kopyalanır. Öğrencide numara, ad, veli ve telefon (hedef sınıf seçilebilir), personelde ad, branş ve rol gelir; aynı numaralı öğrenci ya da aynı adlı kişi atlanır. İki kayıt birbirine bağlı değildir; sınav, yoklama, giriş linki kopyalanmaz. Düğme yalnızca böyle bir birim varken görünür. |
| Kullanılır | Kenar çubuğundaki birim menüsü birimleri kurum adı altında, türüyle gruplar. Şimdilik yalnızca **Dönem dersleri** yeteneği ekranları açıp kapatır (dönemlik ders aktarımı, kişisel deneme); diğer yetenekler türe özel ekranlar geldikçe etkili olur. |
| Kim | Yalnızca platform yöneticisi. |
| Kod | `modules/identity/institution-types.ts` (türler, yetenekler, varsayılanlar) · `identity > institutionProfile / hasCapability / requireCapability` · `ui/AdminInstitutions.tsx` · `app/api/admin/{institution-groups,institutions}/*` · açılış denetimi `scripts/check-institution-types.mjs` |

### Diğerleri
| Kayıt | Oluşur | Kod |
|---|---|---|
| Soru havuzu (`QuestionSource`, `QuestionItem`) | Araçlar → Soru havuzu → **+ Soru yaz** (tek tek ya da yapıştır ve böl) veya **Kaynaktan soru kes** | `modules/question-bank/` |
| Soru bulucu önerisi (tablo değil, `STORAGE_ROOT/question-crop` altında dosya) | PDF kaynak yüklenince sunucuda arka planda. Kesme ekranı kutuları, soru numarasını ve varsa cevabı hazır getirir; şüpheli kutu kırmızıdır ve sebebi yazar. Havuza yalnızca öğretmenin "Havuza ekle" dediği kutular girer. İşlenemeyen PDF'te "Yeniden dene"; bu sırada ve soru bulucu kapalıyken basit bulma çalışır | `modules/question-bank/` · `services/question-crop` |
| Veli linki (`Student.parentTokenHash`) | Takibat → Veli karnesi → "Yeni bağlantı üret" | `modules/reporting/` |
| Haftalık veli raporu (`ParentDispatch`) | Takibat → Haftalık veli raporu | `modules/reporting/` |
| Başarı Skoru ayarları (`Setting`) | Analiz → Başarı Skoru → Ayarlar | `modules/reporting/` |
| Dönem / devre (`AcademicTerm`: eğitim yılının içinde, ad + başlangıç + bitiş, çakışmaz) | Eğitim yılları → seçili yıl → Dönemler / Devreler (kurum hesabı; türün önerdiği adlarla "Önerilenleri doldur"). Özet başlığı dönemin ders haftasını gösterir | `modules/enrollment/` |
| Ezber çizelgesi (ödevin "Ezber" türü: `Homework.kind = MEMORIZATION`, isteğe bağlı plan satırı) | Ezber çizelgesi (`/kurum/ezber`, öğretmen `/ogretmen/ezber`): grup × parça tablosu, hücreye tıklayınca verdi / eksik / veremedi. Teslimi geçmiş, verilmemiş parça borçtur; Özet'te "Ezberde geride kalanlar", takvimde "Ezber teslimi" | `modules/homework/` |
| Dönem / devre karnesi (`TermReportNote`, `TermReportComment`; ayarlar `Setting`: `termReportForm`, `termReportDesign`, `termReportTerm:<id>`) | Dönem / devre karnesi (`/kurum/devre-karnesi`, öğretmen `/ogretmen/kanaat`): 3 sekme — **Değerlendirme** (şablon veya özel çok maddeli davranış matrisi, toplu doldurma, grup/öğrenci ek alanları), **Görüşler** (etüt mesulü, yönetici, ders öğretmeni ve özel kaynak görüşleri), **Karne ve tasarım** (birim logosu, 3 A4 kalıbı, 6 renk, başlık, imza, görünür bloklar ve canlı önizleme); “Karneleri yazdır” her öğrenciyi ayrı A4’te basar. Tüm birim türlerinde `parentReports` yeteneğiyle çalışır | `modules/reporting/` |
| Seviye geçişi (`LevelDecision`: yılın geçer / kalır kararı; eşikler Setting "levelPromotion") | Seviye geçişi (`/kurum/seviye-gecisi`): devam, şifâhî, ezberden öneri; etüt mesulü karar verir; kurum yöneticisi kararlıları yeni yılın gruplarına yerleştirir (aktarım önizlemesine yazılır) | `modules/enrollment/` (karar), `modules/reporting/` (öneri) |
| Yazılı sonuç aktarımı (Excel → `Assessment` WRITTEN) | Sözlü ve yazılı → "Excel’den yazılı aktar" (`/kurum/degerlendirme/yazili-aktarim`): şablon, önizleme, onay | `modules/assessment/` |
| Okul notu (`SchoolGrade`: dönem + öğrenci + okul dersi; 1. ve 2. yazılı, 1. ve 2. performans) | Okul notları (`/kurum/okul-notlari`): Özet (öğrenci × ders dönem puanı, zayıf sayısı) ve ders ders elle giriş; "Excel’den aktar" (`/kurum/okul-notlari/aktar`) şablon, önizleme, onay | `modules/enrollment/` |
| Okul devamsızlığı (`SchoolAbsence`: dönem + öğrenci; özürlü / özürsüz gün) ve sınırı (`Setting > schoolAbsenceLimits`, varsayılan özürsüz 10, toplam 30) | Okul devamsızlığı (`/kurum/okul-devamsizligi`): dönem girişi, yıllık toplam ve "yaklaşıyor / aştı" uyarısı; sınır sayfanın altında (kurum yöneticisi). Özet → Dikkat isteyenler; veli karnesi → Okul notları ve devamsızlığı (örgün lisede kalma / sorumluluk riskiyle) | `modules/enrollment/`, `modules/reporting/` (sınır, risk) |
| Performans görevi (ödevin "Performans görevi" türü: `Homework.kind = PERFORMANCE_TASK`) | Ödevler → Yeni ödev → Tür "Performans görevi" (öğretmen de ders ekranından); durumlar teslim etti / eksik / teslim etmedi. Özet → "Yaklaşan okul yazılıları ve görevler", takvimde "Performans görevi teslimi" | `modules/homework/` |
| Okul yazılısı (takvim etkinliği `SCHOOL_EXAM`) | Takvim → Yeni etkinlik → Tür "Okul yazılısı" (sınıfa bağlanabilir); Özet'te "yazılıya X gün" | `modules/planning/` |
| Veliye aynı gün devamsızlık bildirimi (`AbsenceNotice`: öğrenci + gün; kanal, mesaj, saat) | Yoklama (`/kurum/yoklama`) → "Gelmeyenler: veliye bildir" (ortaokulda): öğrenci başına o gün gelinmeyen dersleri yazan mesaj, WhatsApp / Kopyala / Bildirildi; geri alınabilir | `modules/reporting/` |
| Veli raporu sıklığı (`Setting > parentReportPeriod`: haftalık, haftada iki, iki haftada bir; varsayılanı türden, ortaokulda haftada iki) | Veli raporları → Düzenli veli raporu → "Rapor sıklığı" (kurum yöneticisi); oklar rapor aralığında ilerler | `modules/reporting/` |
| Notu düşen öğrenciler (`gradeDrops`, eşik 15 puan) | Özet → Dikkat isteyenler → "Notu düşen öğrenciler" (okul kayıtları açık birimde) | `modules/enrollment/` (kural), `modules/reporting/` |
| Hazırlık eşikleri (`Setting > readiness`) | Hazırlık → Eşikleri değiştir (kurum yöneticisi; varsayılan hazır 60, geçme 50) | `modules/reporting/` |
| Resmî sınav sonucu (`OfficialExamResult`: dönem + öğrenci + ders, puan ya da girmedi) | Hazırlık → Resmî sonuçlar → Excel ile sonuç aktar, ya da öğrenci kartı → Dönemlik dersler → "Resmî sınav" kutusu (kurum yöneticisi). Geçme 50 sabittir. Dönem dersleri yeniden aktarılınca silinmez | `modules/enrollment/` |
| AÖL giriş bilgisi (`StudentAolLogin`: AÖL okul no ve şifreli saklanan şifre) | AÖL aktarımı → "AÖL bilgilerini toplu yükle" ya da satırda Ekle / Değiştir (kurum yöneticisi; birimde "AÖL sisteminden aktarım" yeteneği açıksa). Şifre ekranda görünmez | `modules/enrollment/` |
| AÖL sınav oturumu (`StudentExamSession`: sınav giriş belgesindeki oturum, yer, salon, sıra) | AÖL aktarımı → "Kayda aktar". Öğrenci profilinde görünür | `modules/enrollment/` |
| Önceki kredi (`Student.priorCredit`) ve mezuniyet ayarları (`Setting > graduation`, varsayılan 170 kredi, dönemde 35) | Hazırlık → Kredi → Önceki kredileri aktar ya da öğrenci kartı → Kredi ve mezuniyet; ayarlar Kredi sekmesinde (kurum yöneticisi) | `modules/enrollment/`, `modules/reporting/` |

---

## 3. Sayfa haritası

### Yönetim paneli `/kurum` (yönetici, etüt mesulü)

```
Özet                      /kurum                 Kurulum rehberi (eksik adım varken), bugünün dersleri, son denemeler, dikkat isteyenler
Giriş
  Yoklama                 /kurum/yoklama         Günün dersleri, ek ders / etüt
  Sözlü ve yazılı         /kurum/degerlendirme   Liste, yeni, sonuç, kâğıt form, uç değerleri ayır
  Ödevler                 /kurum/odevler         Yeni ödev, durum, sınıf / ders raporu
  Denemeler ve optik      /kurum/denemeler       Yeni deneme, havuzdan, optik, TXT, raporlar
Takibat
  Takip                   /kurum/takip           Dikkat isteyenler; Sınıflar / Dersler / Öğretmenler sekmeleri
  Hazırlık                /kurum/hazirlik        Açık lise: öğrenci × ders son dönem denemesi puanı, eşiğe göre renk; Öğrenciler / Dersler / Resmî sonuçlar (deneme × resmî sonuç) / Kredi (mezuniyete kalan, ders önerisi); eşikler; en yakın resmî sınava kalan gün (Özet’te de)
    Resmî sonuçlar        /kurum/hazirlik/resmi-sonuclar  Açık lise: dönem sınavı sonuçlarının Excel aktarımı (şablon dönemin öğrenci–dersleriyle dolu)
    Önceki krediler       /kurum/hazirlik/onceki-krediler Açık lise: öğrencinin bizden önce kazandığı toplam kredinin Excel aktarımı
  Analiz                  /kurum/analiz          Başarı Skoru, sınıf gelişimi, devam raporları, açık lisede Dönem denemeleri ve Ders dağılımı …
  Veli karnesi            /kurum/veli-karnesi    Veli linki üret
  Haftalık veli raporu    /kurum/veli-bulteni    Mesaj önizleme, öğretmen notu, gönderildi olarak işaretleme
Araçlar
  Soru havuzu             /kurum/soru-havuzu     Sorular (tür ve kullanım süzgeçleri, "sınıf görmedi", kartta cevap ve kullanım özeti → yan panelde geçmiş; yazılanda Düzenle) · Kaynaklar ve kesme
    └ Soru yaz            /kurum/soru-havuzu/yaz Tek tek yaz (önizlemeli) · Yapıştır ve böl (?mode=paste) · düzenleme (?id=)
    └ Kaynaktan kes       /kurum/soru-havuzu/kes/[id]  Sayfada kutula, numara ve cevabı düzelt → Havuza ekle; PDF'te kutular soru bulucudan hazır gelir
Yönetim
  Öğrenciler              /kurum/ogrenciler      Liste; + Öğrenci ekle → yan panel; Excel'den yükle → listenin üstünde; Başka birimden ekle → yan panel
    └ AÖL aktarımı        /kurum/ogrenciler/aol-aktarimi  Açık lise, yetenek açıksa, kurum yöneticisi: öğrencileri seç → AÖL'den çek → "Dönem dersleri" ya da "Resmî puanlar" için önizle → kaydet; kredi ve sınav giriş belgesi de alınır. Bu yetenek açıkken Excel'le dönem dersleri sayfası buraya yönlenir
  Personel                /kurum/personel        Sekmeler: Öğretmenler · Etüt mesulleri · Yönetici; + ekle / Düzenle → yan panel; giriş linki
  Sınıflar                /kurum/siniflar        Tablo (telefonda liste); + Yeni sınıf → yan panel
    └ Sınıf sayfası       /kurum/siniflar/[id]   Etüt mesulü, Dersler (salt okunur → Dersler), Öğrenciler
  Dersler                 /kurum/dersler         Bütün dersler tek tablo, sınıf süzgeci; + Ders ekle / düzenle → yan panel
  Ders programı           /kurum/ders-programi   Çakışma listesi; sınıfa / öğretmene göre hafta; + Saat ekle (ders listeden)
  Takvim ve planlar       /kurum/takvim          Takvim (türler: tatil, sınav planı, resmî sınav, toplantı, etkinlik), yıllık ders planı, haftalık plan içe aktarma
  Müfredat                /kurum/mufredat        Ders × düzey konu listeleri, kullanan sınıflar, takip; + Müfredat ekle
  Puan cetvelleri         /kurum/puan-cetvelleri
```

Yukarıdaki liste bütün sayfaların haritasıdır. Birimin menüsü, Raporlar sekmeleri, yeni deneme seçenekleri, kurulum rehberi adımları ve Özet bölümleri türün dosyasından ve açık yeteneklerinden gelir (`app/kurum/_turler/`); ör. Açık lisede Bugün → "Hazırlık", Sınavlar → "Dönem denemeleri", Yönetim → "Dönem dersleri", "Öğretim grupları", "Ders kataloğu"; Dahili derste "Şifâhî ve tahriri", "Tahriri imtihanlar", "Gruplar", "Puan cetvelleri". Kuruma bağlı birimde panel başlığı "Kurum · Tür" olur. Sayfa yardımında ("?") türün adlandırmasını açıklayan kısa bir paragraf çıkar (ör. Dahili derste Sınıflar → "Gruplar"). Menüde olmayan sayfa adresinden açılmaya devam eder.

Arama: her sayfada ⌘K / Ctrl+K (öğrenci, sınıf, ders, öğretmen, sayfa).

Yardım: kenar çubuğunda “Sayfa yardımı” (telefonda üst çubukta ve öğretmen başlığında “?” simgesi, klavyede `?`) açık sayfanın yardımını sağdan açar: amaç, “Nasıl yapılır” adımları, sık sorulanlar, varsa kısa video, ilgili sayfalar. Metinler `src/shared/help/topics-*.ts` dosyalarındadır; sayfa eklenince ya da düğme adı değişince yardımı da güncellenir (test, yardımı olmayan sayfayı yakalar).

**Ortak ekleme kalıbı** (Sınıflar, Dersler, Öğrenciler, Personel): başlıkta "+ … ekle" → `?new=1` → yan panel (`shared/ui/Drawer.tsx`; masaüstünde sağdan, telefonda tam ekran; Esc kapatır; Enter kaydeder). "Kaydet" listeye döner ve eklenenleri yeşil vurgular; "Kaydet ve yenisini ekle" panelde kalır. Boş listede ne yapılacağını söyleyen bağlantı.

Özet'teki kurulum rehberi (`reporting > setupSteps`, `reporting/ui/SetupGuide`) bir kontrol listesidir: eğitim yılı, sınıflar, personel, öğrenciler, dersler, ders programı, takvim ve öğretmenlere giriş linki sırasını izler. Eksik adım ne işe yaradığını anlatan bir satırla, tamamlanan adım sayısıyla gösterilir; sıradaki adımın eylemi birincil düğmedir. Eğitim yılı adımı yıl etkinleştirildiğinde, takvim adımı aktif yılın tarih aralığına denk gelen en az bir kurum geneli tatil kaydı olduğunda, link adımı en az bir öğretmene kişisel giriş linki oluşturulduğunda tamamlanır. Personel, program, takvim ve link adımları kurum kullanmıyorsa atlanabilir (`Setting > setup.skipped`, `PUT /api/org/settings/setup`); bütün adımlar tamamlanınca ya da kalanlar atlanınca liste gösterilmez.

Boş ekranlar iki türlüdür. Sayfada henüz hiç kayıt yoksa `shared/ui/FirstUse` gösterilir: sayfanın ne işe yaradığı, en çok üç adımda nasıl başlanacağı ve ilk eylem (sınıflar, personel, dersler, yoklama, sözlü ve yazılı, ödevler, denemeler, soru havuzu, müfredat, yıllık plan). Süzgeç ya da seçili yıl sonucu boşsa kısa `Empty` kutusu kalır.

### Öğretmen ekranı `/ogretmen` (öğretmen, etüt mesulü; telefon öncelikli)

```
Bugün                     /ogretmen               Eksik girişler, günün dersleri, gün gezinme
  └ Ders ekranı           /ogretmen/ders          Yoklama, işlenen konu, sözlü/yazılı, + Ödev ver
Sözlü ve yazılı           /ogretmen/degerlendirme Derslerim → + Başlat → puan girişi
Kanaat                    /ogretmen/kanaat        Kendi derslerinin öğrencileri için dönem karnesi görüşü
Ödev                      /ogretmen/odev/[id]     Durum işaretleme, kontrol bekleyenleri süzme, seçili öğrencilere toplu işlem
Takip (yalnızca etüt mesulü) → /kurum/takip
```

### Herkese açık

```
/giris, /kayit            Kurum hesabı
/o/<anahtar>              Öğretmen / etüt mesulü girişi
/veli/<anahtar>           Veli karnesi
```

---

## 4. Rol tablosu (yazma yetkisi)

| İşlem | Yönetici | Etüt mesulü | Öğretmen |
|---|:-:|:-:|:-:|
| Sınıf, öğrenci, ders, program, takvim, müfredat, cetvel | ✓ | ✓ | — |
| Personel: öğretmen / etüt mesulü ekleme, rol, mesulün sınıfları, giriş linki | ✓ | — | — |
| Yoklama | ✓ | ✓ | kendi dersi |
| İşlenen konu | ✓ | ✓ | kendi dersi |
| Sözlü / yazılı başlatma ve puan | ✓ | sınıfının bütün dersleri | kendi dersi |
| Ödev verme ve durum | ✓ | ✓ | kendi dersi |
| Deneme, optik, TXT | ✓ | ✓ | — |
| Takip, analiz, veli | ✓ | ✓ (varsayılan kendi sınıfları) | — |

Denetim: sayfalarda `requireOwner` / `requireStaff`, API'de `ownerOrThrow` (yönetici + etüt mesulü) ve `actorOrThrow` (öğretmenin de kullandığı rotalar: yoklama, ödev, işlenen konu, sözlü/yazılı). Kod: `modules/identity/internal/tenant.ts`.
