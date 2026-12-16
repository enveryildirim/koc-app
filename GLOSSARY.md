# Alan sözlüğü

Bu dosya alan kavramlarını tanımlar: bir kavram ne demektir, hangi modülün sahipliğindedir, kodda adı nedir. Kısa kod/ekran ad eşlemesi için [ARCHITECTURE.md › Sözlük](ARCHITECTURE.md#sözlük), mimari kararlar için [docs/adr/](docs/adr/).

**Kural:** Yeni bir modül ya da fonksiyon, burada olmayan bir kavramın adını taşıyorsa kavram önce buraya yazılır. Bir terimin anlamı netleşince tanım aynı commit'te güncellenir.

## Denemeler (`exams`)

**Deneme türü** (`ExamKind`): Bir denemenin sonuçlarının nerede sayıldığını belirleyen sınıf. Bugün beş türü var. `Exam` tablosundaki alanlardan çıkarılır, ayrı bir kolonda saklanmaz. Türü `exams` belirler; diğer modüller alanlara bakarak türü yeniden çıkarmaz.

| Tür | Ekran adı | Nasıl tanınır | Sonucu nerede |
|---|---|---|---|
| ortak | kurum denemesi | aşağıdakilerin hiçbiri değil | `ExamResult` |
| öğretmen sınavı | hocanın sınavı | `courseId` dolu | `ExamResult` |
| bireysel | öğrenciye özel deneme | `targetStudentId` dolu | `ExamResult` |
| dönem | dönem denemesi (kişisel form) | `personalization` kaydı var | `ExamParticipant` (sonuç satırı yok) |
| çalışma kâğıdı | çalışma kâğıdı | `purpose = WORKSHEET` | sonuç girilmez |

**Rapora giren deneme**: Başarı Skoru, analiz, veli karnesi, takip ve müfredat takibinde sayılan denemeler. Bugün bunlar ortak denemeler ve öğretmen sınavlarıdır. Öğretmen sınavının bu kümede kalıp kalmayacağı açık sorudur (bkz. [ADR-0001](docs/adr/0001-deneme-sonucu-okuma-exams-modulunde.md)).

**Bölüm** (`ExamSection`): Bir denemenin ders bazlı parçası (Türkçe 40 soru gibi). Sırası kitapçık sırasıdır. İsteğe bağlı olarak katalogdaki dersin kimliğini (`subjectId`) taşır. Bugün kimliği yalnızca dönem denemesinin bölümleri taşır; havuzdan ya da elle kurulan ortak denemede bölüm adıyla tanınır.

**Bölüm anahtarı**: İki denemedeki bölümün aynı ders olup olmadığına karar verirken kullanılan değer. Bölümde `subjectId` varsa o kullanılır, yoksa katalog normalleştirmeli ad (`catalog > sameSubject`). Bölümün dizideki sırası anahtar değildir: aynı türdeki iki SERBEST denemenin bölümleri farklı olabilir.

**Sonuç istatistiği** (`SectionStat`): Bir öğrencinin her bölümdeki doğru, yanlış, boş ve neti. `ExamResult.stats` kolonunda bölüm sırasıyla JSON olarak saklanır. Bu biçimi yalnızca `exams` bilir; diğer modüller sonucu `exams`'in okuyucusu üzerinden bölüm anahtarıyla okur.

**Azami net** (`totalQuestions`): Bir denemedeki ya da bir bölümdeki soru sayısı. Grafik ve karnelerde ölçeğin üst sınırıdır.

**Deneme durumu**: Listede gösterilen durum: taslak, sonuç bekliyor, puanlandı, arşiv, çalışma kâğıdı. Kişisel (dönem) denemede bütün kitapçıkların sonucu gelince, ortak denemede ilk sonuçla "puanlandı" olur.
