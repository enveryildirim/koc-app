# ADR-0001: Deneme sonucunun biçimini ve deneme türünü `exams` modülü bilir; raporların sorguları `reporting`'de kalır

- Durum: Kabul edildi
- Tarih: 16 Aralık 2026

## Bağlam

`ExamResult.stats` bölüm sırasıyla JSON olarak saklanır. 16 Aralık 2026'da bu biçim yedi yerde (`reporting` içinde ve üç sayfada) elle çözülüyordu. Deneme türü (ortak, bireysel, dönem, çalışma kâğıdı, öğretmen sınavı) ise sekiz yerde `targetStudentId`, `personalization` ve `purpose` alanlarından yeniden çıkarılıyordu. Öğrenci sayfası netleri bölüm adıyla değil sırayla eşliyordu. Bu yüzden bölümleri farklı SERBEST denemelerde ortalamaya yanlış dersin neti girebiliyordu.

ARCHITECTURE.md kural 3'e göre `reporting` bir okuma modelidir ve bütün tabloları doğrudan okuyabilir.

## Karar

1. Sonuç istatistiğinin biçimini yalnızca `exams` bilir. `exams/index.ts`, sonucu **bölüm anahtarıyla** (önce `subjectId`, yoksa katalog normalleştirmeli ad) okuyan saf bir okuyucu sunar. Diğer modüller ve sayfalar `JSON.parse(r.stats)` yazmaz.
2. **Deneme türü** ve **deneme durumu** `exams` içinde adlandırılır ve oradan okunur. "Rapora giren deneme" kuralı da `exams`'te tek yerde durur.
3. Sorgular `reporting`'de kalır. Kural 3 değişmez: `reporting` deneme tablolarını prisma ile okumaya devam eder, yalnızca türü ve biçimi `exams`'ten alır.
4. `stats` JSON olarak kalır. Migration yapılmaz.
5. "Rapora giren deneme" kuralını `exams/server.ts` hazır bir prisma sorgu koşulu olarak verir. `reporting` bu koşulu kendi `where`'ine ekler. Filtreyi veritabanı yapar; kural değişince yalnız bu koşul değişir.
6. Öğrenci sayfasındaki tür başına bölüm ortalamaları `reporting > studentOverview` içinde hesaplanır. Sayfa yalnızca çizer. Hesap, SQLite entegrasyon testinde "aynı tür, farklı bölümler" senaryosuyla sınanır.

## Değerlendirilip seçilmeyenler

- **Sorguları da `exams`'e taşımak** ("puanlı ortak denemelerin sonuçlarını getir"): Daha derin bir modül verirdi, ama deneme verisi için kural 3'ü açmak gerekirdi. Raporların birden çok tabloyu birlikte okuması da zorlaşırdı.
- **Sonuç istatistiğini ayrı tabloya taşımak** (`ExamResultSection` gibi): Bölüm bazlı SQL sorgusu mümkün olurdu. Karşılığında migration ve taşıma paketi değişikliği gerekirdi. Bugün böyle bir sorguya ihtiyaç yok.

## Açık sorular

- Havuzdan kurulan ortak deneme bölüme katalog dersi kimliği kaydetmez (`BankExamInput` bu alanı almaz), elle düzenleme formu da göndermez. Bu yüzden 1. maddedeki "önce kimlik" kuralı bugün yalnızca adla eşleşir. Kimlik kaydedilmeye başlanırsa `updateExam` düzenlemede kimliği korumalıdır.
- Öğretmenin kendi sınavı (`courseId` dolu) bugün rapora giren denemelere dahil. Bunun doğru olup olmadığına henüz karar verilmedi. Karar verilene kadar davranış korunur. Karar verildiğinde değişiklik "rapora giren deneme" kuralında tek satır olur.
