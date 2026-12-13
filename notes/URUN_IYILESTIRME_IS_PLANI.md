---
durum: devam ediyor
tamamlanma_tarihi: null
son_guncelleme_tarihi: "2026-12-13"
---

# DersTakip ürün iyileştirme iş planı

12 Aralık 2026

Öğretmen ve etüt mesulü, günlük işinde oluşan kayıtla kimin desteğe ihtiyacı olduğunu görebilmeli ve ilgili işlemi kendi ekranından açabilmeli. İlk teslimde kayıt durumları güvenilir hâle gelir. İkinci teslimde kullanıcı takip uyarısından ilgili kayda gider ve işini tamamlayabilir. [Ürün değerlendirme raporu](URUN_DEGERLENDIRME_RAPORU.md) · [Ürün tasarım ilkeleri](../KROKI.md#ürün-tasarım-ilkeleri)

## Teslim sırası

| Teslim | Çıktı | Bağımlılık | Tahmini efor |
|---|---|---|---|
| 1. Kayıt durumları | Yoklamada gecikme süresi girişi ve yoklama, ödev, veli paylaşımı ve deneme durumlarının doğru gösterilmesi | Aynı örnek sınıfta mevcut senaryoların kaydı | 4–7 iş günü |
| 2. Uyarıdan işleme geçiş | Eksik yoklamayı tek bağlantıyla açma ve bir öğrenci uyarısından ilgili kayda geçme | Yoklama durumunun doğru hesaplanması | 2–4 iş günü |
| 3. Telefon kullanımı ve göstergeler | İlk görünümde öncelikler, ödevde seçili gruba işlem, raporlarda ölçüm dayanağı | İkinci teslimdeki hedef bağlantıların doğrulanması | 4–7 iş günü |
| 4. Ölçüm ve pilot | Öğretmen iş yükü ve teknik performans için önce/sonra sonuçları, gerekirse sonraki geliştirme kararı | Aynı görevlerin mevcut ve güncellenen sürümde uygulanması | 1–2 iş günü hazırlık ve analiz, pilot için bir eğitim haftası |

Efor tahminleri tek geliştirici için kaba aralıklardır. İlk iki teslim, kullanıcıya değer veren en küçük kapsamdır. İlk teslimin işleri ayrı değişiklikler hâlinde doğrulanabilir. Ölçüm senaryoları ilk teslimden önce hazırlanır.

## 1. Kayıt durumlarını düzelt

| İş | Uygulama | Kabul ölçütü |
|---|---|---|
| **Öğretmen gündemi ve yoklama** | Öğretmen gündeminde bekleyen, alınan ve tatil olan yoklamaları ayır. Devamsız, geç ve izinli sayılarını mevcut kayıttan göster. “Yoklamalar tamam” metnini yoklamaya, işlenen konu durumunu plan kaydına bağla. Ders ekranında kaydetmeden önce gösterilen varsayımları taslak olarak belirt. [Öğretmen gündemi](../src/app/ogretmen/page.tsx) · [Yoklama verisi](../src/modules/schedule/internal/attendance.ts) | Sisteme bir izinli ve bir geç gelen öğrenci girildiğinde iki durum okunabiliyor. Yoklama tamamlanırken konu bekliyorsa her iki bilgi de doğru görünüyor. Varsayılanlar onaya kadar taslak, kayıttan sonra gerçek durum olarak gösteriliyor. |
| **Yoklamada gecikme süresi** | Öğretmen ve kurum yoklamasında öğrenci için “Geç” seçilince satırda isteğe bağlı “Kaç dakika geç geldi?” alanı aç. Ders başlangıcından itibaren geçen süreyi pozitif tam dakika olarak al ve mevcut yoklamayla birlikte kaydet. Süreyi sonradan düzenlenebilir ve temizlenebilir tut. [Öğretmen yoklaması](../src/modules/schedule/ui/QuickAttendance.tsx) · [Kurum yoklaması](../src/modules/schedule/ui/AttendanceForm.tsx) · [Yoklama kaydı](../prisma/schema.prisma) | 12 dakika girilen kayıt yeniden açıldığında “Geç · 12 dk” görünür. Alan boş bırakıldığında ve eski süre bilgisi olmayan yoklamalarda “Geç” görünür. Durum “Geldi”, “Gelmedi” veya “İzinli” yapılırsa gecikme süresi aynı kayıtta temizlenir. |
| **Ödevde kayıt hatası** | Kurum ödev ekranında son başarılı durumu ve kullanıcı değişikliğini ayırt et. Tekil istek başarısız olduğunda satır ve sayaçları son başarılı değere döndür, değişikliği tekrar denemeyi sun. Aynı satırda devam eden işlem ve toplu işlem çakışmalarını ele al. [Ödev durum düzenleyicisi](../src/modules/homework/ui/StatusEditor.tsx) | Ağ kesintisinde sayaçlar kayıtlı veriyi gösteriyor. Tekrar deneme başarılıysa arayüz ile yeniden yüklenen kayıt aynı. Bir öğrencinin durumu değiştirilirken diğer öğrencilerin kayıtları korunuyor. |
| **Veli mesajı ve gönderim sayacı** | WhatsApp’a geçiş ve panoya kopyalamadan otomatik gönderim kaydını kaldır. Kullanıcının takibi için mevcut gönderim kaydı eylemini “Gönderildi olarak işaretle” olarak sun. Geçmiş kayıtların eski yöntemle oluştuğunu ayırt et. Öğretmen notunu, mevcut kaydı ve geri alma akışını koru. [Haftalık veli paneli](../src/modules/reporting/ui/parent/WeeklyPanel.tsx) · [Veli raporu kayıtları](../src/modules/reporting/internal/weekly.ts) | Kopyalama ve WhatsApp’a açma sayacı artırmıyor. Açık işaretleme sayacı bir artırıyor, tekrar tıklama sayıyı şişirmiyor ve geri alma sayıyı düzeltiyor. Eski işlem yeni bir gönderim teyidi olarak görünmüyor. |
| **Deneme sonucu ve katılım dili** | Deneme detayında ve Başarı skoru açıklamalarında eldeki kaydı “sonucu kayıtlı” veya “sonucu bulunmuyor” olarak adlandır. Mevcut hesap ve eski bağlantı adreslerini kullan. [Deneme ayrıntısı](../src/app/kurum/denemeler/%5Bid%5D/_tabs/AbsentTab.tsx) · [Başarı skoru açıklamaları](../src/modules/reporting/score.ts) | Bir sınıfta kısmi sonuç aktarımı varken öğrenci doğrulanmış devamsız gibi görünmüyor. Kullanıcı kaç sonuç beklendiğini ve kaçının kayıtlı olduğunu görebiliyor. |

## 2. Uyarıdan işleme geçişi kur

1. **İlk örnek eksik yoklama.** Haftalık takipteki eksik yoklama listesinde dersin kimliğini ve gününü koru. Programdaki ders için `slot` ve `date`, açılmış oturum için `session` ile mevcut yoklama ekranını aç. Aynı gün aynı sınıfta tekrarlanan dersleri saatle ayırt et. Takibe dönüldüğünde seçili sınıf veya kapsam korunsun. [Takip verisi](../src/modules/reporting/internal/followup.ts#L70) · [Haftalık takip](../src/app/kurum/takip/page.tsx) · [Yoklama ekranı](../src/app/kurum/yoklama/al/page.tsx)
2. **İkinci örnek öğrenci devamsızlığı.** Haftalık takipteki devam gerekçesine öğrenciyi ve uyarıyı üreten tarih aralığını taşıyan bir kaynak bağlantısı ekle. Mevcut devam raporunu kullan, gereken öğrenci filtresini oraya ekle. Öğrencinin adı, aralık ve ilgili kayıt kullanıcıya hazır gelsin. [Takip gerekçeleri](../src/modules/reporting/internal/followup.ts#L91) · [Devam raporları](../src/app/kurum/raporlar/page.tsx)
3. **Uyarıyı kayıttan yeniden hesapla.** Yoklama kaydedildikten sonra eksik ders uyarısı takibe dönüldüğünde listeden kalksın. Plan, ödev ve not gibi diğer bağlantıları pilotta aynı ihtiyaç görüldükçe mevcut ekranlara ekle.

**Teslim ölçütü.** Yönetici veya yetkili etüt mesulü bir eksik yoklama kaydını tek bağlantıyla açar. Doğru ders, tarih ve sınıf hazırdır. Kaydetme sonrası geri döndüğünde aynı kapsamda kalan eksikleri görür. Bir öğrenci devam uyarısı açıldığında rapordaki kayıtlar uyarının tarih aralığıyla eşleşir. Örnek senaryolar iki ders aynı güne denk geldiğinde, bir ders tatil olduğunda ve başka kurumun kimliğiyle bir bağlantı açıldığında da doğrulanır.

## 3. Telefon kullanımını ve gösterge açıklamalarını sadeleştir

| İş | Uygulama ve kabul ölçütü |
|---|---|
| **Haftalık takip ilk görünümü** | Telefonda öğrenciler, eksik yoklamalar ve geciken planlar için kısa bir özet ve ayrıntıya geçiş sun. Uzun öğrenci listesi diğer dikkat alanlarını aşağı itmesin. 390 px genişlikte etüt mesulü sayfa uzunsa da hangi alanın dikkat istediğini ve ayrıntısına nasıl gideceğini ilk görünümde görebilsin. |
| **Ders ekranına bölüm bağlantıları** | Ders başlığından yoklama, sözlü/yazılı ve ödev bölümlerine kısa bağlantılar ver. Kullanıcı uzun sınıf listesini kaydırmadan hedef bölüme gitsin. Yoklama kaydetme akışı ve bölüm sırası mevcut görevleri desteklesin. [Ders ekranı](../src/app/ogretmen/ders/page.tsx) |
| **Ödevde bekleyenler ve seçili gruba işlem** | Kontrol bekleyenleri süz, seçili öğrenci sayısını göster ve yetkili kullanıcıya seçilileri toplu işaretleme imkânı ver. Öğretmen karışık durumlu bir sınıfta seçtiği grubu tek işlemde işler. Önceden doğrulanmış diğer kayıtlar korunur, başarısız kayıtlar görünür. [Kurum ödevi](../src/modules/homework/ui/StatusEditor.tsx) · [Öğretmen ödev ekranı](../src/app/ogretmen/odev/%5Bid%5D/page.tsx) |
| **Skor, kazanım ve öğretmen göstergeleri** | Başarı skorunun yanında dayandığı boyut sayısını göster. Öğrencinin konu performansında soru sayısını ve ölçüm tarihini görünür yap. Öğretmen tablosundaki “Son giriş” etiketini kaynağa uygun adlandır. Öğretmenin derslerindeki sınıf gelişiminde karşılaştırma dönemi ve deneme sayısı okunabilsin. [Başarı skoru](../src/modules/reporting/score.ts) · [Konu analizi](../src/app/kurum/denemeler/%5Bid%5D/_tabs/TopicsTab.tsx) · [Öğretmen takibi](../src/modules/reporting/internal/followup.ts#L393) |

## 4. Pilot ve performans ölçümü

Mevcut ve güncellenen sürümde aynı örnek sınıfı ve aynı başlangıç kayıtlarını kullan. Uygulama öncesi karşılaştırma noktası için ilk üç görevi demoda kaydet. İlk iki teslim sonrasında görevleri, mümkünse pilot kurumdaki ilgili rollerle, aynı koşullarda tekrarla.

| Görev | Başarı ölçütü |
|---|---|
| Öğretmen telefondan bir izinli ve bir geç gelen öğrencinin olduğu yoklamayı alır. Güncellenen sürümde geç gelen öğrenci için ayrıca 12 dakika girer. | Temel yoklama iki sürümde de ek zorunlu alan olmadan tamamlanır. Güncellenen sürümde süre aynı kayıtta saklanır, yeniden açıldığında görünür ve gerektiğinde düzeltilebilir. |
| Etüt mesulü Haftalık takip uyarısından doğru dersin yoklamasını açar ve kaydeder. | Tarihi, sınıfı ve dersi tekrar seçmeden tek bağlantıyla doğru kayda ulaşır. Kaydettiği dersin uyarısı aynı takip kapsamında kalkar. |
| Etüt mesulü mevcut kazanım verisinden ek çalışma hazırlar. Öğretmen çalışmayı verir ve sonraki değerlendirme sonucunu bulur. | İlk kanıt, verilen çalışma ve yeni ölçüm mevcut ekranlardan bulunabilir. Bir adım mevcut akışla karşılanamıyorsa pilotta nerede ve ne sıklıkta yaşandığı kaydedilir. |

Her görevde bitirme süresini, bilgiyi yeniden arama veya seçme adımlarını, elle girilen yeni alanları ve hatadan toparlanmayı kaydet. İlk iki teslimin hedefi **sıfır yeni zorunlu veri alanı**, eksik yoklamada **tek bağlantıyla işlem ekranı** ve üç kritik kayıt senaryosunda **saklanan veriyle aynı ekran sonucu**.

Teknik ölçümde takip ekranı ve özel deneme oluşturucu için ilk açılış, filtre yanıtı ve aktarılan veri boyutunu karşılaştır. Soru havuzunu 5.000 aday sınırının altında ve üstünde birer örnekle dene. Sınırın dışında kalan uygun sorular seçim kapsamını daraltıyorsa sunucu tarafında filtreleme ve elle seçimde sayfalama işini planla. Otomatik seçimin uygun sorulara erişimini ve daha önce bir denemeye eklenen soruların görünürlüğünü ayrıca doğrula. [Havuz aday sorgusu](../src/modules/question-bank/internal/for-exams.ts) · [Deneme oluşturucu](../src/app/kurum/denemeler/havuzdan/page.tsx)

## Doğrulama ve işin kapanışı

- Takip ekranı kaynak kaydın kimliğini ve açıklamasını okur. Yoklama yazımı `schedule`, ödev yazımı `homework`, veli gönderim kaydı `reporting` üzerinden yürür. Mevcut sayfa ve modül arayüzlerini kullan. [Mimari kararlar](../ARCHITECTURE.md)
- Değişen her akışı normal menü veya uyarı bağlantısından başlatarak doğrula. İlgili rol, telefon görünümü, boş veri, eski kayıt, ağ hatası ve yeniden deneme senaryolarını etkilenen akışlarda kontrol et. Değişen modüller için ilgili testleri ve kod denetimini çalıştır.
- Uygulama ekranını veya kayıt akışını değiştiren teslimde ürün krokisini ve ilgili ekran yardımını güncelle. Pilot sonunda ölçülen sonuçlara göre sonraki işi seç. Takip görüşmesi veya ek kontrol tarihi gibi yeni bir kayıt gereksinimini, mevcut ödev ve değerlendirme kayıtlarıyla karşılanamayan tekrarlı bir ihtiyaç varsa ele al. [Ürün krokisi](../KROKI.md) · [Sayfa yardımı](../src/shared/help)

## Uygulama sonucu

İlk üç teslim kaynak koda işlendi. Sentetik tarayıcı senaryolarında geç kalma süresinin kaydedilmesi ve silinmesi, etüt mesulünün uyarıdan doğru derse geçmesi ve aynı kapsamda uyarının kalkması, ağ hatası sonrası ödev kaydının tekrar denenmesi, toplu ödev işleminin seçili öğrenciyle sınırlı kalması ve veli mesajında açık gönderim teyidi ile geri alma doğrulandı. Her iki sürümde de işlenmiş konudan iki soru önerisi alındı. 231 mevcut test, TypeScript kontrolü ve değişen dosyalarda ESLint geçti.

Aynı sentetik kayıtlarla yerel geliştirme sunucusunda üç sıcak açılışın ortanca değerleri ölçüldü. Süre tarayıcıdaki `DOMContentLoaded`, boyut ise ana belge aktarımıdır. Bunlar üretim performansı için başlangıç ölçümü niteliğindedir.

| Görünüm | Önce | Sonra |
|---|---:|---:|
| Haftalık takip | 202 ms · 56.512 bayt | 213 ms · 63.498 bayt |
| Takip sınıflar sekmesi | 142 ms · 26.393 bayt | 147 ms · 26.397 bayt |
| Öğrenciye özel deneme | 109 ms · 24.834 bayt | 111 ms · 24.830 bayt |

**Büyük soru havuzu seçimi tamamlandı · 13 Aralık 2026.** `staging/ai` dalında genel 5.000 aday sınırı kaldırıldı. Öğrenciye özel denemenin adayları ders kapsamına göre alınır. Metin araması ders ve düzeye göre sunucuda süzülür. Elle seçim 40 soruluk sayfalarla çalışır ve önizleme içeriği yalnızca açık sayfa ve seçilen sorular için yüklenir. Otomatik seçim ilgili tüm adaylara erişir. Başka bir dersten 5.001 yeni sorunun eklendiği sentetik Chrome denemesinde eski uygun soruların elle aramada, otomatik seçimde ve öğrenciye özel kazanım önerisinde bulunması doğrulandı. Arşivlenen sorunun mevcut denemede korunup yeniden kaydedildiği de doğrulandı. [Aday sorgusu](../src/modules/question-bank/internal/for-exams.ts)

**Bekleyen kurum pilotu.** Aynı görevlerin gerçek öğretmen ve etüt mesulleriyle bir eğitim haftası boyunca denenmesi, iş yükü kararını tamamlar. Yeni dakika ve veli teyidi alanları için migration eski sentetik kayıtlar üzerinde doğrulandı. Yayınlanan ortam güncellenmeden önce ilgili migration uygulanır. [Migration](../prisma/migrations/20261212120000_attendance_and_dispatch/migration.sql)
