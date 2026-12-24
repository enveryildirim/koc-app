# Mimari — Modüler monolit

Alan kavramları [GLOSSARY.md](GLOSSARY.md), mimari kararlar [docs/adr/](docs/adr/) altındadır.

DersTakip tek bir Next.js uygulaması ve tek bir veritabanı olarak çalışır. Kod ise iş alanına göre **modüllere** bölünmüştür. Her modül kendi tablolarının sahibidir. Dışarıya küçük bir arayüz sunar, iç işleyişini gizler. Modüller arasındaki kurallar ESLint ile otomatik denetlenir.

## Katmanlar

```
src/
  app/        Yalnızca yönlendirme. Sayfa ve route dosyaları modül fonksiyonlarını çağırır ve sonucu gösterir.
              Bir sayfa birden fazla modülü birleştirebilir. Veritabanına doğrudan erişemez.
  modules/    İş alanları (aşağıdaki tablo).
  shared/     Modüllerden bağımsız altyapı: db, errors, http, date, phone, storage (kurum dosyaları), omr/ (optik form kütüphanesi), omr-archive (okutulan optik görüntüleri, 90 gün; `/admin/optik-arsiv`), help/ (sayfa yardımı metinleri), ui/.
```

## Kullanıcı akışları ve modül sorumlulukları

Ekranları kullanıcının tamamlayacağı işe, modülleri ise iş sorumluluğuna göre düzenleriz. Örneğin öğretmen ders ekranında hem yoklama alabilir hem işlenen konuyu işaretleyebilir. Yoklama kaydının sahibi `schedule`, plan ilerlemesinin sahibi `planning` modülüdür. Sayfa, iki işlemi ilgili modüllerin dışa açtığı arayüzler üzerinden bir araya getirir.

Her kayıt sahibi olan modülde yazılır. Diğer ekranlar ve raporlar mevcut kaydı mimari okuma kurallarına göre yeniden kullanır. Küçük ve açık modül arayüzleri, bir değişikliğin etkisini ilgili sorumlulukla sınırlamaya yardımcı olur. Ekran ve veri girişi kararlarında [ürün tasarım ilkelerini](KROKI.md#ürün-tasarım-ilkeleri) izleyin.

## Modüller

| Modül | Sahip olduğu tablolar | Bağımlı olduğu modüller | Ekranlar |
|---|---|---|---|
| `identity` | User, InstitutionGroup (kurum), Institution (birim: tür ve yetenek ayarı), InstitutionMembership, AccessLink | — | `/giris`, `/kayit`, `/o/[token]`, `/api/auth/*` |
| `catalog` | Subject (ders kataloğu), Level (düzey listesi) | identity | `/kurum/dersler?view=catalog`, `/api/org/catalog/*` |
| `enrollment` | AcademicYear, Classroom, StudentPlacement, AcademicYearExclusion, Student (veli alanları hariç), ClassMember, StudentPeriodCourse, StudentAolLogin (AÖL okul no ve şifreli parola), StudentExamSession (AÖL sınav giriş belgesi oturumları) | identity, catalog | `/kurum/ogrenciler`, `/kurum/ogrenciler/aol-aktarimi`, `/kurum/siniflar/[id]`, `/api/org/{classes,students,aol-sync}` |
| `exams` | Exam, ExamResult, ExamPersonalization, ExamParticipant, ExamQuestionImage | identity, catalog, enrollment, question-bank, schedule | `/kurum/denemeler/*`, `/api/org/exams/*` |
| `homework` | Homework, HomeworkStatus, HomeworkItem (yapılacaklar), HomeworkItemCheck | identity, catalog, enrollment, schedule | `/kurum/odevler/*`, `/api/org/homework/*` |
| `schedule` | Teacher, Course, ScheduleSlot, LessonSession, Attendance | identity, catalog, enrollment | `/kurum/ders-programi`, `/kurum/yoklama/*`, `/api/org/{teachers,courses,schedule,attendance}` |
| `question-bank` | QuestionSource, QuestionItem | identity, catalog, curriculum | `/kurum/soru-havuzu/*`, `/api/org/question-bank/*` |
| `curriculum` | CurriculumTopic | identity, catalog | `/kurum/mufredat`, `/api/org/curriculum/*` |
| `planning` | CalendarEvent, LessonPlan, PlanItem, ExtraTopic (plan dışı işlenen konu) | identity, catalog, enrollment, exams, homework, schedule, curriculum | `/kurum/takvim/*` (haftalık plan içe aktarma dahil), `/api/org/{calendar,plans}/*` |
| `assessment` | Rubric, Assessment, AssessmentScore | identity, enrollment, schedule, planning | `/kurum/degerlendirme/*`, `/ogretmen/degerlendirme/*`, `/api/org/{assessments,rubrics}/*` |
| `school-administration` | — | catalog, enrollment, schedule, homework, planning, assessment, curriculum, question-bank | Katalog ve sınıf dersi değişiklikleri, sınıf arşivleme ve müfredat kaydı |
| `transfer` | — | identity, catalog, curriculum, question-bank, enrollment, schedule, planning, assessment | Kurum taşıma: `/admin` → seçili kurum, `/api/admin/institutions/[id]/{export,import,template}` |
| `support` | SupportTicket, SupportMessage | identity | `/destek/*` (kurum tarafı), `/admin/destek/*` (platform yöneticisi), `/api/support/*`, `/api/admin/support/*` |
| `reporting` | Student.parent* (veli paylaşım alanları), Setting, ParentDispatch | hepsi (question-bank hariç; assessment dahil) | `/kurum` (özet), `/kurum/takip`, `/kurum/raporlar`, `/kurum/analiz`, `/kurum/veli-karnesi/*`, `/veli/[token]`, `/admin/kullanim` (platform kullanım özeti) |

Bağımlılık yönü tektir ve döngü yoktur: `identity ← catalog`, `identity ← enrollment ← schedule ← {exams, homework} ← planning ← assessment ← reporting` (planning ayrıca curriculum'u okur); `question-bank` `identity`, `catalog` (ders / düzey) ve `curriculum`'a (kazanım bağı) bağlıdır; `exams` havuzdan deneme kurarken onu okur (`question-bank/internal/for-exams.ts`); `transfer` paketin parçalarını sahibi olan modüllerin `for-transfer.ts` fonksiyonlarıyla okur ve yazar. Bu yön `eslint.config.mjs` dosyasındaki `MODULES` tablosunda tanımlıdır. Yeni bir bağımlılık gerekiyorsa önce o tabloyu güncelleyin.

## Bir modülün içi

```
modules/<m>/
  index.ts     İstemci + sunucu güvenli: tipler, etiketler, saf fonksiyonlar.
               "use client" bileşenleri yalnızca bunu import eder.
  server.ts    `import "server-only"` + internal/ dosyalarının dışa açılan fonksiyonları.
               İstemci bileşenine girerse derleme kırılır.
  internal/    Sorgular ve iş kuralları. Yalnızca modülün kendisi import eder.
  ui/          Modülün React bileşenleri.
```

## Kurallar

1. **Kiracı izolasyonu modülün içindedir.** Kurumla ilgili her sunucu fonksiyonu ilk parametre olarak `ownerId` alır ve filtreyi kendisi uygular. Başka kurumun kaydı "yok" sayılır (`notFound`). Sayfa ve route'lar `ownerId` filtresi yazmaz.
2. **Yazma yalnızca tablonun sahibi olan modülde yapılır.** Başka modülün verisi gerekiyorsa o modülün `server.ts` fonksiyonu kullanılır. Bir modül yalnızca başka bir modül için gereken fonksiyonu kendi `internal/for-<istemci>.ts` dosyasına koyar (örnek: `exams/internal/for-enrollment.ts`).
3. **reporting bir okuma modelidir.** Raporlar birçok modülün tablosunu birlikte okuduğu için `reporting` bütün kurum tablolarını prisma ile doğrudan **okuyabilir**. Yazma istisnaları veli paylaşım alanları (`parentTokenHash`, `parentTokenSealed`, `parentSharedAt`, `parentViewedAt`, `parentNote`) ve kendi tablolarıdır: `Setting` (Başarı Skoru ayarları, haftalık rapor şablonu) ve `ParentDispatch` (haftalık veli raporu notu ve gönderim kaydı).
4. **Hatalar Next.js'ten bağımsızdır.** Modüller `shared/errors` hatalarını fırlatır (`invalid`, `notFound`, `conflict`, `unauthorized`, `forbidden`). Route'lar `shared/http > api()` ile sarılır; bu sarmalayıcı hatayı `{ error }` gövdeli 400/404/409/401/403 yanıtına çevirir. İstemciden kaynaklanan diğer hatalar da 500 değil 4xx olur: bozuk JSON 400, benzersizlik çakışması (Prisma P2002) 409, bulunamayan kayıt (P2025) 404, Prisma'nın reddettiği değer 400:
   ```ts
   export const DELETE = api<Params<{ id: string }>>(async (_req, ctx) => {
     await deleteCourse(await ownerOrThrow(), (await ctx.params).id);
   });
   ```
   Sayfalar için ayrı fonksiyonlar vardır (`findExam`, `findStudent` vb.). Bunlar `null` döner; sayfa da Next'in `notFound()` fonksiyonunu çağırır.
5. **Herkese açık akışlar açıkça adlandırılır.** Giriş gerektirmeyen fonksiyonlar `ownerId` almaz ve adlarından anlaşılır: `parentReportByToken`. Cevap anahtarı gibi gizli verinin gösterilip gösterilmeyeceğine bu fonksiyonlar karar verir.
6. **Geçmişi olan kayıtlar arşivlenir.** Sınıfta yoklama, ödev, plan, takvim etkinliği, değerlendirme veya tarihsel üyelik varsa sınıf saklanır. Ders değerlendirmesi ve öğretmen geçmiş oturumu aynı şekilde korunur. `school-administration > removeClassroom` geçmiş denetimini, arşiv kaydını ve tekrar eden program satırlarının kaldırılmasını tek işlemde yürütür. Arşivli sınıf tekrar kaldırılırsa adı ve arşiv tarihi korunur. Silme route'u `{ archived }` döner. Geri alma `POST …/[id]/restore` ile yapılır.

7. **API sözleşmesi tek biçimdir.**
   - **Adlar:** API yolları, sorgu parametreleri ve JSON alanları İngilizcedir (`/api/org/exams/[id]/results`, `?class=…&from=…`). Sayfa adresleri ve arayüz metni Türkçedir (`/kurum/denemeler`). Yorumlar Türkçe kalabilir.
   - **Yöntemler:**

     | Yöntem | Ne zaman | Yanıt |
     |---|---|---|
     | `GET` | Okuma | 200 |
     | `POST` | Yeni kayıt oluşturma | **201**, `created({ id })` ile |
     | `POST …/<eylem>` | Eylem (`restore`, `copy`, `bulk-delete`, `key-sync`, `import`) | 200 |
     | `PATCH` | Kısmi güncelleme: yalnızca gönderilen alanlar değişir | 200 |
     | `PUT` | Bütün form ya da bütün küme yerine yazılır (ayarlar, öğretmenin sınıfları, veli notu, düzenleme formu) | 200 |
     | `DELETE` | Tek kaydı siler ya da arşivler. Gövde taşımaz | 200 |

     Toplu silme `DELETE` gövdesiyle değil, `POST …/bulk-delete` ile yapılır.
   - **Hata ve onay:** Hata yanıtı her zaman `{ error }` gövdesi taşır. Kullanıcının onayı gerekiyorsa 409 ile `{ confirm: true, error }` döner. İstemci onayı kendi ekranında sorar, sonra gövdeye `confirm: true` ekleyip isteği yeniden gönderir.
   - **İstemci:** Bileşenler `fetch` yazmaz; `shared/ui/request > send(url, method, body)` kullanır. `send` nesne gövdeyi JSON olarak, `FormData`'yı olduğu gibi gönderir. Ağ hatasında fırlatmaz, `{ ok: false, error }` döner. İkili veri ya da akış okuyan çağrılar istisnadır.

8. **Modül kendi girdisini doğrular.** Route gövdeyi olduğu gibi verir (`await req.json()`); modül fonksiyonu `input: unknown` alır ve ilk iş `shared/validation > parse(Şema, input)` ile tipli veriye çevirir. Şema modülün `internal/` dosyasında `XxxInput` adıyla durur; ortak alan kuralları `field` yardımcılarındadır (`text`, `optText`, `id`, `optId`, `ymd`, `int`, `ids`). Geçersiz girdi şemadaki Türkçe iletiyle 400 olur. Kayıt sahipliği gibi veritabanı kontrolleri şemada değil, parse'tan sonra koddadır. Veritabanından okunan JSON'u normalleştiren fonksiyonlar fırlatmaz, gevşek kalır.
   ```ts
   const EventInput = z.object({ title: field.text(200, "Başlık gerekli."), startDate: field.ymd(), classroomId: field.optId() });
   export async function createEvent(ownerId: string, input: unknown) {
     const e = parse(EventInput, input);
     …
   }
   ```

## Sözlük

Kodda İngilizce ad, ekranda Türkçe ad:

| Kod | Ekran | | Kod | Ekran |
|---|---|---|---|---|
| owner / org | kurum paneli: birim (eski adıyla kurum) | | session | ders (oturum), yoklama alınan ders |
| institution group / institution | kurum / birim (yönetici paneli) | | slot | ders programı satırı |
| classroom / class | sınıf | | attendance | yoklama |
| subject | ders (katalog) | | assessment | değerlendirme (yazılı/sözlü not) |
| level | düzey | | rubric | ölçek |
| course | sınıfta okutulan ders | | exam | deneme |
| teacher (role MENTOR) | öğretmen (etüt mesulü) | | homework | ödev |
| curriculum topic | müfredat konusu, kazanım | | plan / plan item | yıllık plan / konu |
| question bank / source | soru havuzu / kaynak | | parent link | veli bağlantısı, karne |
| written | yazılı (soru kağıdı) | | outliers | uç değerler |

## Denetim

- `npm run lint` modül sınırlarını denetler:
  - Bir modülün `internal/` klasörü dışarıdan import edilemez.
  - Tanımlı olmayan yönde modül bağımlılığı kurulamaz.
  - `app/` ve `shared/` veritabanına (`@/shared/db`) doğrudan erişemez.
- `server-only` paketi, sunucu kodunun istemci paketine girmesini derleme sırasında engeller.
- Lint göreli ve takma adlı import yollarını çözer. Tablo sahipliği denetimi `prisma`, `db` ve `tx` üstünden doğrudan Prisma mutasyonlarını kapsar. İç içe yazmaları ve ham SQL’i kod incelemesinde denetleyin.
- `npm test` birim testlerini çalıştırır (Vitest, `src/**/*.test.ts`, test dosyası test ettiği dosyanın yanında). Veritabanı ve Next.js gerekmez; saf fonksiyonlar test edilir: net ve puan hesabı, kitapçık eşlemesi, madde analizi, sonuç okuma ve deneme türü (`exams`), optik okuyucu TXT satırı, optik form tarama ve kimlik şeridi (`shared/omr`; tarama testi formu canvas olmadan piksele çizer), başarı skoru, cevap normalleştirme, tarih ve uç değer yardımcıları. Bu hesaplara dokunan değişiklikte önce testi güncelleyin.

## Sayfa geçişi

Sayfa geçişinde iskelet (`loading.tsx` ya da sayfanın tamamını saran `<Suspense>`) kullanılmaz. Ekranda bir yer tutucu belirince React gerçek içeriği yaklaşık 300 ms bekletir. Bu yüzden 30–80 ms'de hazır olan sayfa bile ~310 ms'de açılıyordu (7 Aralık ölçümü: menü geçişleri 311–353 ms → 29–127 ms). Geri bildirim üç katmanlıdır:

1. Üstte ince ilerleme çubuğu (`shared/ui/NavProgress`, 120 ms sonra görünür).
2. Tıklanan bağlantı hemen "seçiliyor" görünür. Menü ve sekme bağlantılarının içine `<LinkPending />` konur, görünüm CSS'tedir.
3. Geçiş 300 ms'yi aşarsa içerik hafifçe solar (`.nav-dim`, `data-navigating`).

Gerçekten yavaş bir sayfada (ölçerek) yalnızca yavaş bölüm kendi `<Suspense>` sınırına alınır. Başlık, sekmeler ve süzgeçler beklemeden gelir.

## Çoklu basım ve arkalı önlü

Bir ekran birden çok öğrenci ya da form basıyorsa her birimin kapsayıcısına `data-print-unit` konur (12/12/14 mm kenar boşluklu adlandırılmış sayfaya akan belgede `data-print-unit="flow"`) ve `PrintButton`'a `duplex` verilir. `shared/print/duplex` yazdırmadan hemen önce birimlerin sayfa sayısını ölçer, tek sayfada bitenin arkasına boş sayfa ekler. Chrome `break-before: right` kuralında boş sayfa eklemediği için CSS tek başına yetmez. Birimin içinde `break-inside: avoid` kullanılır, `avoid-page` ölçümde dikkate alınmaz.

## Yeni özellik eklerken

1. Özelliğin hangi modülün tablolarına yazdığını belirleyin; kod o modüle gider.
2. Fonksiyonu `internal/` içine yazın, `server.ts`'ten dışa açın. İlk parametre `ownerId` olsun.
3. Sayfa veya route bu fonksiyonu çağırsın. Route ise `api()` ile sarın.
4. Yeni bir modül gerekiyorsa `eslint.config.mjs > MODULES` tablosuna ekleyin.

## Kurum, birim ve yetenek

- **Kurum ve birim:** `InstitutionGroup` (ekranda "kurum") birimleri bir araya getiren bir addır; birimlerin verisini okumaz. `Institution` (ekranda "birim") veri ayrımının (`ownerId`) kendisidir; öğrenci, sınav ve rapor sorguları birim içindedir. Aynı kişi iki birimde iki ayrı kayıttır. Her birimin bir kurumu (`groupId`) ve türü (`type`) vardır; ikisi de zorunludur. Açılışta `scripts/check-institution-types.mjs` bunu migration'lardan önce denetler.
- **Tür ve yetenek:** türler (`MIDDLE_SCHOOL`, `HIGH_SCHOOL`, `OPEN_HIGH_SCHOOL`, `INTERNAL_COURSES`), yetenekler ve türlerin varsayılanları `identity/institution-types.ts` dosyasında saf veridir (`TYPE_DEFAULTS`: açık · kapalı ama açılabilir · bu türde yok). `Institution.features` yalnızca varsayılandan farklı ayarları saklar (JSON). Çözüm `resolveCapabilities`; sunucuda `institutionProfile(ownerId)` (istek başına bir kez), `hasCapability`, `requireCapability` (kapalıysa 403).
- **Modüller türe bakmaz.** Modül yetenek okur ya da değeri parametre olarak alır; `src/modules/**` içinde (identity hariç) tür kodu yazmak ESLint hatasıdır. Türlerin varsayılanları `institution-types.test.ts` anlık görüntüsündedir: bir türün satırı değişince görüntü de bilerek güncellenir.
- **Kapalı yetenek:** yeni kayıt açılmaz (route `requireCapability`); var olan kayıt kendi adresinden açılır ve okunur. Tür değişince yalnızca `type` yazılır; veri silinmez, taşınmaz, yetenek ayarı kalır.
- **Yönetim:** platform yöneticisi `/admin`'de kurum açar (`POST /api/admin/institution-groups`), kuruma birim açar (`POST …/[id]/institutions`, `{ name, type }`; kurumun diğer birimlerindeki OWNER üyelikleri kopyalanır; birim yalnızca bu yoldan açılır), birimin adını, türünü ve yeteneklerini değiştirir (`PATCH /api/admin/institutions/[id]` `{ name?, type?, features? }`). Birim başka kuruma taşınmaz. Birimi olan kurum silinmez.
- **Başka birimden ekle:** `identity > copySourceUnits(ownerId)` aynı kurumun, oturumdaki hesabın OWNER olduğu diğer birimlerini verir; `requireCopySource` kaynak birimi bu listeyle denetler (değilse 403). Kopyalama kendi modülündedir: `enrollment > copyStudents`, `schedule > copyTeachers` (`/api/org/students/copy`, `/api/org/teachers/copy`, yalnız kurum yöneticisi). Kopya yeni ve bağımsız bir kayıttır; birimler arası bağ yoktur.
- **Oturum:** `InstitutionChoice` birimin `type` ve `group` bilgisini taşır; birim menüsü birimleri kurum adı altında gruplar.
- **Dönemler (`AcademicTerm`, kurum türleri planı 2.7):** eğitim yılının dönemleri (dahili derste devreler) `enrollment`te; `saveAcademicTerms` listeyi kimliğe göre eşitler (yıl içinde, çakışmasız), `academicTermOn(ownerId, gün)`. Önerilen adlar türün deneyim dosyasından (`terms`, `labels.term`); modül türü bilmez. Dönemin ders haftası saf `planning > termWeek` (kurum geneli tatil haftaları sayılmaz). AÖL'nin `term` sayısı henüz bu kayda bağlı değil.
- **Ezber (kurum türleri planı 4b):** ezber parçası ayrı tablo değil, `Homework.kind = "MEMORIZATION"` olan ödevdir; durumlar aynı (`HomeworkStatus`), etiketler `statusesFor(kind)` ile "Verdi / Eksik / Veremedi / Dinlenmedi" okunur ve ödev oranına katılır. Borç saf `isMemorizationDebt` (teslim günü geçmiş, eksik ya da veremedi); `memorizationSheet` ve `memorizationDebts` `homework`te. Plan satırı bağı (`planItemId`, `planTopic`) homework→planning bağımlılığı olmadığı için rotada `planning > findPlanItem` ile doğrulanır. Ekran `memorization` yeteneğine bağlı.
- **Devre karnesi ve seviye geçişi (4b):** `reporting > recordSummaries(öğrenciler, from, to)` devam, şifâhî (ORAL), tahriri (WRITTEN) ve ezberi bir aralıkta özetler; karne dönemin (`AcademicTerm`) tarihlerini, geçiş önerisi aktif yılın başından bugünü kullanır. Elle yazılan adab + görüş `TermReportNote` (reporting). Öneri saf `promotionSuggestion` (eşikler Setting "levelPromotion"; verisi olmayan ölçüt katılmaz); karar `LevelDecision` (enrollment). Yeni yıla yerleştirme ayrı akış değil: `previewAcademicYearTransfer` kararı okur (kalır → aynı ad, geçer → `nextLevelName`) ve `placePromotedStudents` aktarım kaydını (`saveAcademicYearTransfer`) yazar. Ezber oranında "dinlenmedi" parça sayılmaz. Ekranlar `levelPromotion` yeteneğine bağlı.
- **Yazılı sonuç aktarımı (4b):** `assessment > importWrittenResults` Excel'i (`enrollment > readWorkbookSheet`) önizler ve onayda tek ölçütlü ("Puan", en yüksek puan kadar) yazılı değerlendirme açar; aynı ders + tarih + başlık engellenir.
- **Okul kayıtları (4c, `schoolRecords`):** okul not çizelgesi `SchoolGrade` (dönem + öğrenci + katalog dersi; 2 yazılı + 2 performans) ve okul devamsızlığı `SchoolAbsence` (dönem + öğrenci; özürlü / özürsüz gün) `enrollment`te; okul dersleri sınıfın `kind = SCHOOL`, kataloğa bağlı dersleridir. Puan kuralları saf `enrollment/school-records.ts` (dönem puanı girilen notların ortalaması, yıl sonu dönem puanlarının, geçme 50; devamsızlık durumu `absenceStatus`, risk `schoolRisk`: 1–3 zayıf sorumluluk, 4+ tekrar). Excel aktarımı önizleme + onay özetiyle (`importSchoolRecords`, boş not hücresi var olanı değiştirmez). Sınır ayarı `Setting > schoolAbsenceLimits` (reporting; varsayılan özürsüz 10, toplam 30, 2 gün kala uyarı). Yıllık durum `reporting > schoolStandings`, Özet listesi `schoolWatchList`; veli karnesinde `school` eki. Kalma/sorumluluk riskini gösterip göstermemek türün deneyimindedir (`schoolRisk`: örgün lisede açık, ortaokulda kapalı); modüle `includeRisk` / `ParentReportOptions` değeri geçer.
- **Performans görevi ve okul yazılısı (4c):** performans görevi ayrı tablo değil, `Homework.kind = "PERFORMANCE_TASK"` olan ödevdir (durumlar "Teslim etti / Eksik / Teslim etmedi"; `statusesFor`), oluşturma rotada `performanceTasks` yeteneği ister; Özet listesi `homework > upcomingPerformanceTasks`, takvimde `PERFORMANS`. Okul yazılısı takvimde `SCHOOL_EXAM` etkinlik türüdür (sınıfa bağlanabilir); Özet "yazılıya X gün" `planning > upcomingSchoolExams`. Ülke geneli tarih önerisi yok.
- **Ortaokul (4d):** yoklamada gelmeyenin velisine aynı gün bildirim `AbsenceNotice` (reporting; öğrenci + gün tekil, gönderim tarayıcıda, kayıt `updateAbsenceNotice`), mesaj saf `reporting/absence-notice.ts`; ekranda gösterilmesi türün deneyimindedir (`absenceNotice`). "Notu düşen öğrenciler" saf `enrollment > gradeDrops` (son dönemde 2. yazılı / 2. performans / dönem puanı öncekinden 15+ düşük), Özet verisi `schoolWatchList().drops`. Yeni deneme formlarındaki şablonlar türün `newExam.types` listesinden (ortaokul LGS + Serbest, örgün lise TYT + AYT + Serbest). Veli raporu sıklığı `Setting > parentReportPeriod` (reporting; saf aralık hesabı `reporting/weekly.ts > periodStartOf / periodEnd`); varsayılan türün `reportPeriod`'u, aralığın ilk günü `ParentDispatch.weekStart`'ta saklanır.
- **Açık lise hazırlık matrisi (`readiness`):** `reporting > readinessOverview(ownerId, dönem?)` kayıt döneminin dönemlik derslerini (`enrollment > currentPeriodScope`, `periodCourseRoster`) her öğrencinin o dersteki son puanlanmış dönem denemesiyle (`exams > latestPeriodScores`) birleştirir. Durum kuralları ve süzme saf veridir (`reporting/readiness.ts`); eşikler `Setting > readiness` (`PUT /api/org/settings/readiness`, kurum yöneticisi; varsayılan hazır 60, geçme 50). Ekranlar: `/kurum/hazirlik`, Raporlar → Ders dağılımı, Özet → Sınava hazırlık. Resmî sınav sonuçları `enrollment` modülündedir (`OfficialExamResult`, `StudentPeriodCourse`'a yabancı anahtarla bağlı değil ki dönem dersleri yeniden aktarılınca silinmesin): Excel aktarımı önizleme + onay özetiyle (`importOfficialResults`), elle giriş `setOfficialResult` (`/api/org/official-results`, kurum yöneticisi, `periodCourses`). Geçme puanı mevzuat sabitidir (`OFFICIAL_PASS_SCORE = 50`), Hazırlık eşiğinden bağımsızdır. Karşılaştırma saf `reporting > officialComparison`. En yakın resmî sınav: takvimde `OFFICIAL_EXAM` türü, `planning > nextOfficialExam`. Kredi ve mezuniyet: `Student.priorCredit` (enrollment, `setPriorCredit` / `importPriorCredits`, `/api/org/prior-credits`), girdi `enrollment > creditRecords`; hesap saf `reporting > creditSummary` (resmî sınavda bir kez geçilen dersin kredisi sayılır; kalınan dersler en eski dönemden, dönem sınırına kadar önerilir), `reporting > creditOverview`; ayarlar `Setting > graduation` (170 / 35). Veli karnesi açık lisede (`readiness` açıksa) `preparation` eki taşır: şu anki dönemin dersleri (durum, resmî sonuç), en yakın resmî sınav ve kredi özeti; karnenin tarih aralığından bağımsız, bugünkü durumdur.
- **Deneyim katmanı (`src/app/kurum/_turler/`):** her türün dosyası (`ortaokul`, `orgun-lise`, `acik-lise`, `dahili`) menüyü, Raporlar sekmelerini, yeni deneme seçeneklerini, kurulum adımlarını, terimleri ve sayfa yardımına eklenen türe özgü paragrafları (`help`; `shared/ui/HelpButton` `notes` olarak alır) seçer; ortak sayfa ve sekme kataloğu `ortak.ts`'tedir. `deneyim.ts > profileFor(type, capabilities)` yeteneği kapalı maddeyi çıkarır; sayfalar `sunucu.ts > experienceFor(ownerId)` ile okur. Menü sunucuda hesaplanıp `shared/ui/OrgNav`'a ve ⌘K aramasına parametre olarak gider (`shared`, `app`'i import edemez). Modüle tür değil değer geçer: ör. `reporting > setupSteps(ownerId, steps)`. ESLint: modüller ve shared `_turler`'i kullanamaz, bir türün dosyası başka türün dosyasını import edemez. Her türün çözülmüş profili `turler.test.ts` anlık görüntüsündedir. Menüde olmayan sayfa da kendi adresinden açılır; Raporlar'da türün listesinde olmayan sekme adresle istenirse şeride eklenir.

## Ders, sınıf üyeliği ve etüt mesulü

- **Ders kataloğu ve düzey listesi (`Subject`, `Level`, catalog):** kurumun dersleri ve düzeyleri (9, LGS, Seviye-2…), sınıftan bağımsız. Kimlik id'dir; `code` kurumda tekil, düzenlenebilir kısa koddur (içe aktarma / eşleştirme için, bağ değildir); `key` adın karşılaştırma anahtarıdır (`catalog > subjectKey` / `levelKey`: büyük/küçük harf, şapka, kesme, ı/i farkı ve `shared/subjects > ALIASES` eş adları önemsiz). Sınıf dersi, sınıf düzeyi, soru, müfredat satırı, ödev ve yıllık plan kataloğa `subjectId` / `levelId` ile bağlıdır; yanlarındaki ad sütunu (`name`, `subject`, `grade`, `level`) katalogdaki yazılıştır. Yazan modül adı `catalogResolver` / `resolveSubject` / `resolveLevel` ile çevirir (katalogda yoksa açılır). Soru ve müfredat sınıfa bağlı değildir: sınıfı açılmamış düzeyin de sorusu olur. Ders ve düzey seçenekleri (soru havuzu, müfredat, MCP, sınıf dersi formu) katalogdan gelir (`catalogNames`).
  - **Ad değişikliği:** `school-administration`, katalog dersinin veya düzeyinin adını ve ilgili modüllerdeki etiketleri tek veritabanı işleminde günceller. Her modül kendi tablolarını yazar. Sınıf dersi başka katalog dersine geçirildiğinde program, ödev, plan ve değerlendirme bağlantıları aynı işlemde taşınır. Aynı yılın planları birleşirse `relinkPlanItems` değerlendirme bağlantılarını eşleşen satıra taşır. Geçmiş yoklama oturumlarının ders adı korunur.
  - **Bağlama ve onarım:** `prisma/catalog-backfill.ts`. Sunucu açılışında (`instrumentation-node.ts`) önce katalog anahtarları güncel kurala göre yeniden hesaplanır, yeni kurala göre aynı sayılan kayıtlar birleşir (`rekeyCatalog`; aynı sınıfta aynı derse düşen sınıf dersleri ve aynı yılın yıllık planları da birleşir: `prisma/catalog-merge.ts`, kural `planning > planMerge`); sonra bağlı kayıtların adı katalogdakine eşitlenir (kimlik kazanır), bağsız kayıt varsa doldurma çalışır; üretimde elle betik gerekmez. Elle rapor: `scripts/catalog-backfill.ts` (`--apply` yazar, seed de çağırır).
  - **Aynı ders mi:** iki tarafta da katalog kimliği varsa kimlik karşılaştırılır (ör. müfredat takibinde plan ve soru). Kimliği olmayan ad (deneme bölümü "Matematik", "T.C. İnkılap Tarihi"; istemcideki ders listeleri) `catalog > sameSubject` ile eşlenir: anahtar eşitliği, eş adlar dahil, parça eşleşmesi yok ("Tarih" "İslam Tarihi" değildir). Eski `subjectMatches` tahmini kaldırıldı.
  - Öğretmenin kişisel soruları (PersonalQuestion) ve genel havuz ders adını metin olarak taşır. Katalog ilişki sayımlarını (kullanım) kendi tablosunun ilişkilerinden okur; başka tabloya yazmaz.
- **Ders (`Course`, schedule):** sınıfın dersi = sınıf + katalog dersi; (classroomId, name) ve (classroomId, subjectId) tektir. Türü (`kind`): okul, mesleki, dini, hazırlık, etüt. Tür yalnızca varsayılanları belirler. `external` = başka kurumda alınan ders (bilgisini sorumlusu, genelde etüt mesulü girer).
- **Ders tek yerde açılır:** yalnızca `createCourse` (Yönetim → Dersler). Program satırı ve ek ders var olan derse bağlanır: `parseSlot` dersi `courseId` (ya da var olan ad) ile çözer, yoksa 400. Ödev ve yıllık plan dersi ad ile taşır; formlar adı sınıfın derslerinden seçtirir. Ürün tarafındaki harita: `KROKI.md`.
- **Programla bağ:** derse bağlanmamış eski program satırları `syncCourses` → `courseIdFor` ile bağlanır (gerekirse ders açılır; tür addan: `guessCourseKind`). Ders yeniden adlandırılırsa program satırlarının adı da değişir; geçmiş yoklama oturumları değişmez.
- **Program çakışması** (`schedule/internal/clashes.ts`): kesin çakışma 409; uyarı 409 + `{ confirm: true }` (`shared/errors > needsConfirm`), istemci onaylayıp `confirm: true` ile yeniden gönderir.
- **Ana sınıf ve ek üyelik (enrollment):** `Student.classroomId` bugünkü ana sınıfı, `ClassMember` bugünkü ek sınıfları gösterir. Sınav ve sınıf raporlarında tarihsel ana sınıf `StudentPlacement` üzerinden çözülür. Bir sınıfın bütün öğrencileri `listStudents({ inClass })`; yoklama bunu kullanır.
- **Etüt mesulü:** `Teacher.role = MENTOR`; sınıfa `Classroom.mentorId` ile bağlanır. Classroom enrollment'ındır ama Teacher schedule'ındır; bu yüzden öğretmenin etüt mesulü olduğu route'ta (`schedule > findTeacher`) doğrulanır, sonra `enrollment > setClassroomMentor` yazar; Personel sayfasından toplu atama `enrollment > setMentorClasses` (`PUT /api/org/teachers/[id]/classes`) ile. Branşı yoktur.

## Kurum taşıma (transfer)

Platform yöneticisi bir kurumun ders yapısını ve içeriğini paket (zip) olarak indirir, başka bir kuruma (aynı ya da başka ortamda) yükler. İki kullanım: şablon kurumdan yeni kurum kurmak ve kurumu ortamlar arasında (yerel → test → üretim) taşımak.

- **Paket:** `manifest.json` (biçim, şema sürümü = son migration, kaynak kurum, parçalar), `catalog.json` (her zaman), seçilen parçalar (`curriculum.json`, `questions.json`, `classes.json`: etkin yılın sınıfları ve dersleri, `plans.json`: o sınıfların yıllık planları, yalnızca sınıflarla; `holidays.json`: etkin yılın başından itibaren kurum geneli tatiller; `rubrics.json`: puan cetvelleri) ve `files/<depo anahtarı>`. Okuma kuralları `transfer/internal/package.ts`: yalnızca bu adlar, dosya türü ilk baytlardan, açılmış boyut sınırlı. Paket yalnızca aynı şema sürümündeki ortama yüklenir.
- **İçe aktarma ekler, değiştirmez:** her kayıt yeni kimlik alır; hedefte **önceden** aynısı olan atlanır (ders / düzey: katalog `key`; konu: ders + düzey + ünite + konu + kazanım kodu; soru: görsel parmak izi ya da tür + metin; sorusu olmayan kaynak: ad + tür; sınıf: hedef yıl + ad; sınıf dersi: sınıf + katalog dersi, arşivdeki dahil; yıllık plan: sınıf + yıl + ders; tatil: ad + tarihler; puan cetveli: ad). Paketin kendi içindeki tekrarlar korunur. Bu yüzden aynı paket ikinci kez yüklenince bir şey eklenmez.
- **Önizleme = uygulama − commit:** önizleme aynı işlemi veritabanı işleminde çalıştırıp geri alır; dosya yazılmaz. Uygulamada dosyalar işlemden önce yeni anahtarlarla yazılır, kullanılmayanlar ve hata olursa hepsi silinir.
- **Sınıfların yılı:** içe aktarırken seçilir (`enrollment > classYearChoices`). Varsayılan: hedefte aynı numaralı yıl, yoksa etkin yıl, o da yoksa paketteki yıl yeni açılır (hedefte o numarada ya da çakışan tarihte yıl yoksa). Yeni açılan yıl, kurumda hiç yıl ve sınıf yoksa etkin olur; yoksa Yönetim → Eğitim yılları'ndan etkinleştirilir. Sınıf dersleri öğretmensiz, sınıflar etüt mesulsüz gelir.
- **Yıllık planlar:** konu listesi (metin) taşınır, satırlar hedefte `planning > buildSlots` ile hedef yılın takvimine (hedefin tatilleri) yeniden dağıtılır; başlangıç aynı yıl numarasında ve yılın içindeyse korunur, değilse yılın ilk günü olur. Kazanım bağı paketteki konu eşlemesiyle, yoksa adla kurulur. "İşlendi" işaretleri ve yoklama bağı gelmez. Tatiller planlardan önce eklenir: tatillerle birlikte taşınan plan kaynaktaki haftalara düşer. Tatiller tarihleriyle olduğu gibi gelir (başka yıla kaydırılmaz: dini bayramlar her yıl başka güne düşer).
- **Hazır şablonlar:** uygulamayla gelen ders ve düzey kataloğu (`transfer/templates.ts`: ortaokul ve örgün lise için MEB dersleri, dahili ders için Seviye dersleri). `POST /api/admin/institutions/[id]/template` şablonu paket gibi `catalog` parçasına çevirip aynı yoldan ekler (önizleme, var olan atlanır). Birim türüne önerilen şablon kurum deneyimindedir (`_turler`, `transferTemplate`); modül türü bilmez. Açık lise şablonu AÖL ders kodları listesi gelince eklenecek.
- **Taşınmayan:** öğrenci, öğretmen, program, tatil dışındaki takvim etkinlikleri ve sınıfa özel tatiller, yoklama, ödev, deneme ve not sonuçları, açılmış değerlendirmeler, genel havuz yayını, öğretmenin kişisel sorusu.
- **Yeni parça eklerken:** sahibi olan modüle `internal/for-transfer.ts` (`export…Package` / `import…Package(ownerId, input, …, tx)`, girdiyi zod ile doğrular), `transfer/internal/transfer.ts`'te sıraya ekleyin, `package.ts > PART_FILES` ve `eslint.config.mjs > MODULES` güncellenir.

## Destek talepleri (support)

Kurum tarafı platform yöneticisine hata bildirir, soru sorar ya da istekte bulunur; yazışma talebin içinde sürer.

- **Kim açar:** bir kurumda etkin olan hesap (kurum yöneticisi ya da üye). Kurum yöneticisi kurumun bütün taleplerini, üye yalnızca kendi açtıklarını görür. Kişisel giriş linkiyle gelen öğretmen / etüt mesulü açamaz (hesabı yok). Platform yöneticisi bütün kurumların taleplerini `/admin/destek`'te görür.
- **Durum:** `OPEN` (yöneticinin yanıtı bekleniyor), `ANSWERED` (kurumun yanıtı bekleniyor), `CLOSED`. Yazan taraf karşı tarafı bekler: yönetici yazınca `ANSWERED`, kurum yazınca `OPEN`; "Gönder ve kapat" ya da kapat düğmesi `CLOSED`. Kapalı talebe yazmak yeniden açar.
- **Okunmadı:** `adminReadAt` / `requesterReadAt`; talebi açınca o tarafın işareti güncellenir. Son mesaj karşı taraftansa ve işaret ondan eskiyse okunmamış sayılır. Menüde sayı: kurum tarafında okunmamış yanıtı olan talepler (`SiteHeader` ve kurum paneli kenar çubuğu), yöneticide yanıt bekleyen talepler (Yönetim düğmesi ve sekmesi).
- **Sayfa bağlamı:** Destek bağlantısı bulunulan sayfayı `?from=` ile taşır; talep o adresi (`page`, yalnızca site içi yol) kaydeder.
- **Ekran görüntüleri:** mesaj başına en çok 5, PNG / JPG / WEBP, 5 MB; talebin kurumunun deposuna yazılır, anahtarlar `SupportMessage.images` (JSON). `GET /api/support/tickets/[id]/images/[key]` yalnızca talebi görebilene ve anahtar o talebin mesajındaysa verir.

## Eğitim yılı

- **Kurumun aktif çalışma yılı** (`AcademicYear`) Yönetim → Eğitim yılları bölümünde etkinleştirilir. Kurumun tarih aralıkları çakışamaz. Yeni yıl ve sınıfları önceden hazırlanabilir. Sınıf adı yıl içinde benzersizdir.
- **Öğrenci yerleşimi** (`StudentPlacement`) ana sınıfı ve ek grupları tarih aralıklarıyla saklar. Yıl etkinleştirme, mevcut ekranların okuduğu `Student.classroomId` ve `ClassMember` alanlarına yeni yılın yerleşimlerini tek işlemde uygular. Kaydedilen aktarmama kararları korunur.
- **Şablon kopyası** programı ve yıllık planın konu listesini yeni sınıfa alır. Gerçekleşen oturumlar ve plan ilerlemesi kaynak yılda kalır. Varsayılan program ve ders listeleri aktif yılı kullanır.
- **Geçmiş deneme analizi** kayıt zamanına değil sınav tarihine göre ana sınıfı çözer. Başarı Skoru, beklenen denemeleri her deneme gününün sınıfına göre hesaplar. Geçiş öncesine ait doğrulanabilir üyelik bulunamadığında sınıf bilinmiyor olarak gösterilir.

## Roller ve kişisel giriş linki

- **Oturum türleri** (`identity > getSession`): kurum hesabı (e-posta + şifre) ya da kişisel linkle giren personel (`AccessLink`). JWT'de `sub` = kurum, personelde ayrıca `lid` = link. Link silinir/yenilenirse oturum geçersiz olur (her istekte link aranır).
- **Yetki:** `requireOwner` / `ownerOrThrow` kurum hesabını ve **etüt mesulünü** (yönetici yetkisi) kabul eder. Kalıcı erişim veren işlemler (yapay zekâ bağlantısını yönetme, giriş linki oluşturma/yenileme/görme, etüt mesulü rolü ve sınıfı atama) yalnızca kurum hesabındadır: `accountOwnerOrThrow` / `isAccountOwner`; mesulün yetkisi kendi linkine bağlıdır, linki iptal edilince geride erişim bırakmamalı. öğretmen panele girerse `/ogretmen`'e yönlenir, kurum API'leri 401 döner. `requireStaff` öğretmen ekranı içindir. `actorOrThrow` öğretmenin de kullandığı rotalar içindir (yoklama, işlenen konu); TEACHER için kaydın o öğretmene ait olduğunu ilgili modül denetler (`schedule > teachesSubject`: programda satırı ya da dersin sorumlusu).
- **Eşitleme:** öğretmenin adı/rolü schedule'dadır; değişince `identity > syncAccessLink`, silinince `revokeAccessLink` çağrılır.
- **Öğretmen ekranı:** `/ogretmen` ("Bugün": eksik girişler + günün dersleri, veri `reporting > teacherAgenda`) ve `/ogretmen/ders` (işlenen konu + telefona uygun yoklama `QuickAttendance`).

## Değerlendirme (`assessment`)

- **Puan cetveli** (`Rubric`) yöneticinindir; kriterler `[{ name, max }]` (1–8 kriter, 1–100). Değerlendirme açılınca kriterler `Assessment.criteria`'ya **kopyalanır**; cetvel sonradan değişse/silinse de puanlar bozulmaz.
- **Değerlendirme** derse (`Course`) bağlıdır; isteğe bağlı plan satırına (`planItemId`, `planTopic`) bağlanır — ezber parçası gibi. Puan: kriter sırasıyla `scores`, `total`, `percent` (0–100) ya da `absent`.
- **Yetki:** öğretmen yalnızca girdiği / sorumlu olduğu derste açar, puan girer, siler (`courseFor` → `schedule > teachesSubject`). Öğrenci sınıfın üyesi olmalı (`listStudents({ inClass })`). Cetvel API'leri yalnızca yönetici.
- **Okumalar:** `listAssessments`, `assessmentSheet`, `studentAssessments` (profil), `classAssessmentSummary` (sınıf sayfası: son 30 gün sayı, ortalama, değerlendirilmemiş öğrenci).

## Soru havuzu (`question-bank`)

- **Dosyalar** `shared/storage` ile `STORAGE_DIR/<ownerId>/` altında durur (varsayılan `./storage`, git dışı). `public/` kullanılmaz; görseller `ownerId` denetleyen route'lardan sunulur. Dosya türü ilk baytlardan belirlenir.
- **Kesme tarayıcıda yapılır.** PDF `pdfjs-dist` ile tuvale çizilir; sunucuya yalnızca kesilmiş PNG'ler ve 0–1 oranlı kutu (`crop`) gider.
- **Otomatik bulma** `question-bank/detect.ts > detectQuestions()` saf fonksiyonudur (mürekkep izdüşümü, sütun ve boşluk analizi). Yapay zekâ dedektörü eklenirken aynı `DetectedBox` tipini döndürmeli; `QuestionItem.origin` (`MANUAL | AUTO | AI`) ve `text` alanları bunun için hazırdır.
- **Soru bulucu (sunucu)** `services/question-crop` Python motorudur; ayrı süreç olarak `QUESTION_CROP_CMD --json <pdf>` ile çalışır (`internal/auto-detect-runner.ts`). PDF yüklenince arka planda başlar; işler sırayla, süre aşımıyla çalışır; sonuç `STORAGE_ROOT/question-crop/<kaynak>.json`. Kesme ekranı `GET …/sources/[id]/auto-detect` ile yoklar; sonuç `auto-detect.ts > suggestionsByPage` ile sayfa kutularına çevrilir (numara, varsa cevap, şüpheli kutu kırmızı ve sebepli). Bir kutu tek sayfadaki tek soru olduğundan bölünmüş sorunun devamı ve ortak yönerge ayrı kalır, kutu incelenecek işaretlenir. Başarısız sonuç da saklanır; kesme ekranındaki “Yeniden dene” (`POST …/auto-detect/retry`) onu silip işi yeniden kuyruğa alır. Soru bulucu kapalıysa, çalışıyorsa ya da sonuç vermezse `detectQuestions()` kullanılır; soru bulduğu belgede önermediği sayfa (kapak, cevap anahtarı) boş açılır. Kural değişikliği ayrı `question_crop` deposunda ölçülerek yapılır, buraya kopyalanır.

## Deneme sonuçları (`exams`)

- Sonuç varsa bölüm sırası, soru sayıları, havuz soruları ve kitapçık eşlemeleri sabittir. Cevap anahtarı düzeltmesi veya havuzdan anahtar eşitlemesi, sonuçları aynı veritabanı işleminde yeniden puanlar.
- Puanlama, analiz, kişisel çözüm ve tekrar önerileri kaydedilen anahtarı ve kitapçık konumlarını ortak kuralla yorumlar. Havuzdaki cevap ayrı düzenlendiğinde çözüm ekranında kayıtlı deneme cevabı gösterilir.

## Müfredat (`curriculum`)

- Ders + düzey için ünite / konu / kazanım listesi; Excel ile içe ve dışa aktarılır (`parseCurriculumTable`, `CURRICULUM_COLUMNS`).
- Plan seçilen müfredat düzeyini `curriculumLevelId` alanında saklar. Ders kimliğiyle birlikte bu değer TYT, AYT veya okul müfredatı setini belirler. Otomatik seçimde sınıf düzeyi kullanılır.
- Benzersiz kazanım kodu, başlık veya ünite değişse de aynı set içindeki kazanım kimliğini korur. Set kaydı ve silme, plan ve soru bağlantılarıyla birlikte tamamlanır. Havuzdan kurulan deneme kazanım kimliklerini saklar. Müfredat takibi mevcut kimlikleri kullanır ve eski metinleri tek karşılık bulunduğunda eşler.
- Takip: `reporting > curriculumTracking` (düzey özeti: sınıf planları, işlenen / geciken, değerlendirme, havuz, deneme) ve `reporting > planTopicTracking` (bir sınıfın bir dersi: konu takibi sayfası). Düzey → sınıf / deneme türü eşlemesi `curriculum > gradeScope`.
