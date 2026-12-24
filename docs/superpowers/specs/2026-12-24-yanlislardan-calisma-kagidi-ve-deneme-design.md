# Yanlışlardan Çalışma Kağıdı ve Deneme Oluşturma (Konu Bazlı Öneriler)

Tarih: 2026-12-24
Durum: Tasarım onayı bekliyor

## 1. Amaç ve Gerekçe

`/kurum/denemeler/[id]/benzer` ekranı, soru havuzundan kurulmuş bir denemede yanlış ya da boş bırakılan sorulardan tekrar materyali üretmek için kullanılır.

Bugünkü iki temel kısıt ekranın gerçek kullanımda verimini düşürüyor:
1. **Aday önerisi yalnızca sıkı metin/görsel benzerliğine (`>= 0.80` TF-IDF kosinüs) bakıyor.** İlmihal, Tecvid, Tarih gibi sözel/kavramsal derslerde veya kalıp tekrarı olmayan sorularda aynı konudan iki farklı soru bu eşiğe ulaşmıyor; üstelik metni yazılmamış kesilmiş sorular hiç öneri alamıyor. Sonuç olarak çoğu soruda *"Havuzda benzeri yok."* yazıyor.
2. **Ekran yalnızca çalışma kağıdı (`purpose=worksheet`) açıyor** ve seçilen tüm soruları tek bir `"Genel"` bölümüne topluyor. Öğretmen yanlışlardan ister **çalışma kağıdı**, ister **telafi denemesi**, isterse **ikisini birden** oluşturmak istiyor.

Veritabanında `QuestionItem` zaten `curriculumTopicId`, `subjectId`/`subject`, `topic`, `levelId`/`grade` ve `difficulty` alanlarını taşıyor; kullanım geçmişi (`bankUsage`) de mevcut. Yeni migration gerekmeden ekranı konu/kazanım destekli ve çift çıktılı hâle getirebiliriz.

## 2. Hedefler, Hedef Dışındakiler ve Kaçınılacaklar

### Hedefler
- **Katmanlı öneri:** Önce varsa metin/görsel benzerleri (`Benzer soru` / `Aynı soru`), ardından **aynı kazanım** (`curriculumTopicId`), ardından **aynı ders + aynı konu** (`subject` + `topic`) soruları önerilir. Hem yazılı hem kesilmiş sorularda çalışır.
- **Akıllı sıralama:** Adaylar *sınıfın daha önce görmediği → aynı düzey → en az kullanılmış → yakın zorluk* sırasıyla listelenir; kaynak denemede zaten çıkmış sorular, arşivdekiler, onay bekleyenler ve geri çekilenler hariç tutulur.
- **Konuya göre gruplama:** Aynı bölüm ve konudaki birden fazla yanlış soru (ör. `İlmihal · Sualler tekrarı` #1, #2, #3) tek kartta toplanır; aynı aday havuzu tekrar tekrar listelenmez.
- **Üç çıktı yolu:**
  1. **Çalışma kağıdı hazırla** → `Havuzdan sınav / çalışma kağıdı` ekranı `WORKSHEET` modunda, ders bölümleri korunarak açılır.
  2. **Deneme hazırla** → aynı ekran `EXAM` modunda, ders bölümleri korunarak açılır.
  3. **İkisini birden oluştur** → yan panel (`Drawer`) üzerinden tek işlemde hem çalışma kağıdı hem tekrar denemesi oluşturulur.
- **Geriye dönük uyumluluk:** `practiceSuggestions` dönüşünde `items` alanı korunur; mevcut entegrasyon testleri kırılmaz.

### Hedef Dışındakiler
- `question-bank/similarity.ts` kopya/kardeş soru algoritması ve `0.80` eşiği değiştirilmez (soru ekleme ve deneme içi çakışma denetimi aynen kalır).
- Öğrenciye kendiliğinden bildirim/atama yapılmaz; her şey öğretmenin onayıyla oluşur.
- Yapay zekâ / embedding üretimi veya veritabanı şema değişikliği (migration) yoktur.

### Kaçınılacaklar
- Bir konuda 20–30 soruyu kart içinde açık hâlde yığmak (ilk 4 aday görünür, kalanlar açılır).
- Her soruya iki ayrı checkbox koymak (görsel kalabalık ve karar yorgunluğu).
- Çift oluşturmada deneme doğrulaması başarısız olduğunda yarım kalmış bir çalışma kağıdı bırakmak (iki kayıt tek transaction içinde yazılır).

## 3. Değerlendirilen Yaklaşımlar

1. **Yaklaşım 1 — Konu bazlı gruplama + Tek tik seçim + "İkisini birden oluştur" çekmecesi *(Seçilen)***:
   - Aynı konudaki yanlışlar tek kartta, solda yanlış yapılanlar, sağda tekrarsız havuz önerileri.
   - Alt çubukta `Çalışma kağıdı hazırla`, `Deneme hazırla` ve `İkisini birden oluştur` (`Drawer`).
   - Çekmece, iki sütundan da seçim varsa varsayılan olarak *yanlışlar → çalışma kağıdı*, *havuz önerileri → tekrar denemesi* ayırır; tek tıkla *"Aynı sorularla ikisi de"* seçeneğine geçilebilir.
   - **Neden seçildi:** Öğretmeni çift kutucukla yormaz, en doğal pedagojik akışı tek adımda çözer ve mevcut kurucuyu da bölüm koruyarak iyileştirir.
2. **Yaklaşım 2 — Her soruda `[ÇK]` ve `[Deneme]` diye iki ayrı sepet:**
   - Soru bazında tam kontrol sunar ancak her kartta kutucuk sayısını ikiye katlayıp günlük kullanımı ağırlaştırır.
3. **Yaklaşım 3 — Çift oluşturmayı yalnızca `Havuzdan kurma` ekranına bırakmak:**
   - Daha az yeni kod gerektirir ama tek seferde hem çalışma kağıdı hem deneme üretmek isteyen öğretmeni iki tura böler.

## 4. Teknik Tasarım ve Sözleşmeler

### 4.1. Modül Sınırları (`ARCHITECTURE.md` uyumlu)
Yeni modül bağımlılığı eklenmez (`exams` zaten `question-bank`, `curriculum`, `catalog`, `enrollment`, `schedule`, `identity` modüllerine bağlıdır):
- `question-bank/internal/for-exams.ts` → `topicCandidatesForItems(...)` (`question-bank/server.ts` üzerinden dışa açılır).
- `exams/practice.ts` (+ `practice.test.ts`) → saf fonksiyonlar: eşleşme katmanı birleştirme, aday sıralama ve konu gruplama.
- `exams/internal/for-practice.ts` → `practiceSuggestions` zenginleştirilir (`groups` + `items`).
- `exams/internal/schemas.ts` & `exams/internal/from-bank.ts` → `PracticeBundleInput` ve `createPracticeBundle(ownerId, input)`.
- `app/api/org/exams/from-bank/bundle/route.ts` → `POST` (`api()` + `ownerOrThrow()` + `created()`).

### 4.2. Katmanlı Aday Eşleştirme ve Sıralama

**Uygunluk filtresi:** `ownerId`, `archivedAt: null`, `needsReview: false`, `withdrawnByAuthorAt: null`, `id not in inExam`.

**Eşleşme katmanları (öncelik sırası):**
1. `sibling` (**Benzer soru**) — `similarForItems` sonucu.
2. `same` (**Aynı soru**) — `similarForItems` sonucu.
3. `outcome` (**Aynı kazanım**) — yanlış sorunun `curriculumTopicId`'si ile aynı `curriculumTopicId`'ye sahip sorular (yazılı ve kesilmiş).
4. `topic` (**Aynı konu**) — aynı katalog dersinde (`subjectId` varsa kimlik, yoksa `subjectKey(subject)`) `topicKey` ile aynı konuyu paylaşan sorular (kazanım bağı olmayan soruların da yakalanması için kazanım bağlı sorularda da yedek olarak aranır).

**Sıralama (katman içinde):**
1. Sınıfın daha önce görmediği (`!seen`) önce
2. Aynı düzey (`levelId` veya `levelKey(grade)` eşleşmesi) önce
3. Kullanım sayısı (`uses`) artan
4. Yanlış sorunun zorluğuna yakınlık (`|difficulty - targetDifficulty|`) artan
5. Bağ kırıcı: `id` artan

Her konu grubunda sunucu en fazla `30` aday döndürür; arayüz ilk `4` adayı gösterir, geri kalanı `"+N soru daha göster"` ile açılır.

### 4.3. Konuya Göre Gruplama (`exams/practice.ts`)
- Grup anahtarı:
  - `curriculumTopicId` varsa: `${section}|outcome:${curriculumTopicId}`
  - Yoksa `topic` doluysa: `${section}|topic:${topicKey(topic)}`
  - İkisi de boşsa: `item:${id}` (konusuz soru tek başına ayrı kartta kalır)
- Aynı gruptaki yanlışlar `wrong` azalan → `no` artan sırayla dizilir.
- Gruptaki tüm yanlışların adayları tek havuzda birleştirilir (aynı soru birden fazla yanlışla eşleşirse en yüksek öncelikli eşleşme etiketi korunur).
- Gruplar `maxWrong` azalan → `totalWrong` azalan → `section` (tr) → ilk sorunun `no`'su artan sırayla dizilir.

### 4.4. Arayüz (`PracticePicker.tsx` ve `benzer/page.tsx`)
- **Başlık:** `"Yanlışlardan çalışma kağıdı ve deneme"` (adres `/kurum/denemeler/[id]/benzer` değişmez).
- **Üst çubuk:** `<N> yanlış / boş soru · <G> konu` (varsa `· <M> konunun havuzda önerisi yok`) + hızlı işlemler:
  - `Yanlışların hepsini işaretle`
  - `Her konudan yanlış sayısı kadar taze soru seç` (gruplar arası çakışmasız dağıtım, önce görülmemiş adaylar)
  - `Seçimi temizle`
- **Grup kartı:**
  - Başlık: `Bölüm · Konu` · yanlış numaraları (`3 yanlış: #1, #2, #3`) · sağda `en çok K öğrenci yanlış / boş` (birden fazla öğrenci varsa).
  - Sol sütun: yanlış yapılan sorular (`Aynı soruyu kullan` kutusu; arşiv/onay/silinmiş ise neden kullanılmadığı).
  - Sağ sütun: `Bu konudan X soru seç` kısayolu + ilk 4 aday + `Aynı konudan +K soru daha göster`. Her adayda eşleşme rozeti (`Benzer soru`, `Aynı soru`, `Aynı kazanım`, `Aynı konu`), MC dışı tür etiketi, farklı düzeydeyse düzey etiketi ve kullanım durumu (`sınıf daha önce gördü` / `N× kullanıldı` / `hiç kullanılmadı`).
  - Aday yoksa: konusu varsa *"Bu konuda havuzda başka uygun soru yok."*, konusu yoksa *"Konusu girilmemiş; havuzda benzeri yok."*
- **Sabit alt çubuk:**
  - `Çalışma kağıdı hazırla` → `/kurum/denemeler/havuzdan?select=...&purpose=worksheet&group=subject&name=...`
  - `Deneme hazırla` → `/kurum/denemeler/havuzdan?select=...&purpose=exam&group=subject&name=...`
  - `İkisini birden oluştur` → yan panel (`Drawer`) açar.

### 4.5. Havuzdan Kurucuda Bölüm Koruma (`havuzdan/page.tsx`, `bankExamSections.ts`)
- `group=subject` parametresi verildiğinde `havuzdan/page.tsx`, seçilen soruları `subject` değerlerine göre (ilk görülme sırasıyla) bölümlere ayırıp `preset.sections` olarak `BankExamBuilder`'a aktarır.
- `purpose=exam` ise `EXAM`, `purpose=worksheet` ise `WORKSHEET` modunda açılır.

### 4.6. Çift Oluşturma Çekmecesi ve API (`POST /api/org/exams/from-bank/bundle`)
- **Dağıtım modu:**
  - Hem sol sütundan (yanlışlar) hem sağ sütundan (öneriler) seçim varsa varsayılan **Ayrı sorular** (*Çalışma kağıdı ← yanlışlar*, *Deneme ← havuz önerileri*).
  - Yalnızca bir taraftan seçim varsa varsayılan **Aynı sorularla ikisi de**.
  - İki taraftan da seçim varken kullanıcı tek tıkla iki mod arasında geçiş yapabilir.
- **Alanlar:** Ortak tarih (varsayılan bugün), çalışma kağıdı adı (`${exam.name} · çalışma kağıdı` + varsa öğrenci), deneme adı (`${exam.name} · tekrar denemesi` + varsa öğrenci), deneme kitapçık sayısı (`1`–`4`, varsayılan `1`). Deneme türü `SERBEST`, `courseId` kaynak denemenin dersi (varsa).
- **Deneme uygunluk kontrolü:** Deneme tarafında optikle okunamayan (`OPEN`/`FILL`), cevapsız veya 5 şıktan fazla şıklı soru varsa çekmecede listelenir ve **"Uygun olmayanları denemeden çıkar"** düğmesi sunulur (çalışma kağıdında kalırlar).
- **Atomik işlem:** `createPracticeBundle` tek `prisma.$transaction` içinde `selectBankSections` ile çalışma kağıdını (`WORKSHEET`, `booklets: 1`) ve denemeyi (`EXAM`, seçilen `booklets`) oluşturur; `201` ile `{ worksheet: { id, name }, exam: { id, name } }` döner.
- **Başarı durumu:** Çekmece içinde her iki kayıt için `Kitapçığı aç`, `Düzenle` ve deneme için `Denemeye git` bağlantıları gösterilir.

## 5. Uygulayıcıya Bırakılan Ayrıntılar

- Yardım metinlerinin (`src/shared/help/topics-gunluk.ts`) ve `KROKI.md` ilgili satırının yeni akışa göre güncellenmesi.
- Birim testleri (`src/modules/exams/practice.test.ts`, `bankExamSections` preset bölümü) ve entegrasyon testleri (`src/tests/education-workflows.test.ts` içinde aynı kazanım/konu adayları ve `createPracticeBundle` atomikliği).
- CSS ve responsive düzen ince ayarları (mevcut `card`, `badge`, `btn-primary`, `btn-secondary`, `Drawer` bileşenleri kullanılarak).
