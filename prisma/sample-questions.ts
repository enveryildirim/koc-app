/**
 * Örnek Kurum birimlerinin soru havuzu için demo soruları. Hepsi bu proje için yazılmış özgün sorulardır;
 * konu adları örnek müfredattaki (sample-curriculum.ts) adlarla aynıdır, böylece sorular kazanımlara bağlanır.
 * Her sorunun cevabı ve çözümü vardır; çoktan seçmeli soruların cevap harfleri set içinde dağıtılmıştır.
 */

export type SampleQuestion = {
  subject: string;
  grade: string;
  topic: string;
  difficulty: 1 | 2 | 3;
  type: "MC" | "TF" | "FILL" | "OPEN";
  stem: string;
  options?: string[];
  answer: string;
  explanation: string;
};

/** Bir ders + düzey seti. ai: yapay zekâ yazmış gibi kaydedilir, öğretmen onayı bekler (onay kuyruğu görünsün diye). */
export type SampleSet = { subject: string; grade: string; ai?: boolean; questions: Omit<SampleQuestion, "subject" | "grade">[] };

type Item = Omit<SampleQuestion, "subject" | "grade">;
const mc = (topic: string, difficulty: 1 | 2 | 3, stem: string, options: string[], answer: string, explanation: string): Item =>
  ({ topic, difficulty, type: "MC", stem, options, answer, explanation });
const tf = (topic: string, difficulty: 1 | 2 | 3, stem: string, answer: "D" | "Y", explanation: string): Item =>
  ({ topic, difficulty, type: "TF", stem, answer, explanation });
const fill = (topic: string, difficulty: 1 | 2 | 3, stem: string, answer: string, explanation: string): Item =>
  ({ topic, difficulty, type: "FILL", stem, answer, explanation });
const open = (topic: string, difficulty: 1 | 2 | 3, stem: string, answer: string, explanation: string): Item =>
  ({ topic, difficulty, type: "OPEN", stem, answer, explanation });

/* ------------------------------- 8. sınıf (Örnek Lise ve Örnek Ortaokul) ------------------------------- */

const MATEMATIK_8: SampleSet = { subject: "Matematik", grade: "8", questions: [
  mc("Çarpanlar ve Katlar", 2, "72 sayısının kaç tane pozitif tam sayı böleni vardır?", ["6", "8", "10", "12"], "D",
    "72 = 2³ · 3² olduğundan pozitif bölen sayısı (3 + 1) · (2 + 1) = 12'dir."),
  mc("Çarpanlar ve Katlar", 2, "18 ve 24 sayılarının EBOB'u ile EKOK'unun toplamı kaçtır?", ["66", "72", "78", "84"], "C",
    "18 = 2 · 3², 24 = 2³ · 3. EBOB = 2 · 3 = 6, EKOK = 2³ · 3² = 72. Toplam 6 + 72 = 78."),
  mc("Üslü İfadeler", 1, "2⁻³ ifadesinin değeri kaçtır?", ["1/8", "−1/8", "8", "−8"], "A",
    "Negatif üs, tabanın çarpmaya göre tersini alır: 2⁻³ = 1 / 2³ = 1/8. İşaret değişmez."),
  mc("Üslü İfadeler", 2, "0,00045 sayısının bilimsel gösterimi hangisidir?", ["4,5 × 10⁻⁵", "4,5 × 10⁻⁴", "45 × 10⁻⁵", "0,45 × 10⁻³"], "B",
    "Bilimsel gösterimde katsayı 1 ile 10 arasında olmalıdır. Virgül 4 basamak sağa kayarak 4,5 elde edilir: 4,5 × 10⁻⁴. 45 × 10⁻⁵ ve 0,45 × 10⁻³ aynı sayıdır ama katsayıları 1 ile 10 arasında değildir."),
  mc("Kareköklü İfadeler", 2, "√48 ifadesi a√b biçiminde yazılıyor (b mümkün olan en küçük doğal sayı). Buna göre a + b kaçtır?", ["7", "10", "14", "19"], "A",
    "48 = 16 · 3 olduğundan √48 = 4√3. a = 4, b = 3 ve a + b = 7. (2√12 yazmak b'yi en küçük yapmaz.)"),
  mc("Cebirsel İfadeler ve Özdeşlikler", 2, "(x + 3)² ifadesinin özdeşi hangisidir?", ["x² + 9", "x² + 3x + 9", "x² + 9x + 6", "x² + 6x + 9"], "D",
    "(a + b)² = a² + 2ab + b² özdeşliğinden (x + 3)² = x² + 2 · 3 · x + 9 = x² + 6x + 9."),
  mc("Doğrusal Denklemler", 1, "3x − 7 = 11 denkleminin çözümü kaçtır?", ["5", "6", "7", "8"], "B",
    "Her iki tarafa 7 eklenir: 3x = 18. Her iki taraf 3'e bölünür: x = 6."),
  mc("Basit Olayların Olma Olasılığı", 2, "Hilesiz bir zar atıldığında üst yüze asal sayı gelme olasılığı kaçtır?", ["1/6", "1/3", "1/2", "2/3"], "C",
    "1'den 6'ya kadar asal sayılar 2, 3 ve 5'tir (1 asal değildir). Olasılık 3/6 = 1/2."),
  mc("Üçgenler", 2, "Dik kenar uzunlukları 6 cm ve 8 cm olan bir dik üçgenin hipotenüsü kaç cm'dir?", ["9", "10", "12", "14"], "B",
    "Pisagor bağıntısı: c² = 6² + 8² = 36 + 64 = 100, c = 10 cm."),
  tf("Eşitsizlikler", 1, "2x + 1 > 7 eşitsizliğini sağlayan en küçük tam sayı 4'tür.", "D",
    "2x + 1 > 7 ⇒ 2x > 6 ⇒ x > 3. 3'ten büyük en küçük tam sayı 4'tür; ifade doğrudur."),
  open("Geometrik Cisimler", 3, "Taban yarıçapı 3 cm, yüksekliği 10 cm olan dik dairesel silindirin hacmini hesaplayınız (π = 3 alınız). İşlemlerinizi gösteriniz.", "270 cm³",
    "Silindirin hacmi taban alanı × yüksekliktir: V = π · r² · h = 3 · 3² · 10 = 3 · 9 · 10 = 270 cm³."),
] };

const TURKCE_8: SampleSet = { subject: "Türkçe", grade: "8", questions: [
  mc("Fiilimsiler", 2, "Aşağıdaki cümlelerin hangisinde zarf-fiil (bağ-fiil) kullanılmıştır?",
    ["Okumak için sessiz bir yer aradı.", "Yarın gelecek misafirler için hazırlık yaptık.", "Eve dönünce ödevlerini yaptı.", "Bahçedeki çiçekler açmıştı."], "C",
    "“dönünce” sözcüğü -ınca ekiyle türemiş bir zarf-fiildir. “Okumak” isim-fiil, “gelecek” sıfat-fiildir; D seçeneğinde fiilimsi yoktur."),
  mc("Sözcükte Anlam", 1, "Aşağıdaki cümlelerin hangisinde “ağır” sözcüğü mecaz anlamda kullanılmıştır?",
    ["Ağır çantayı tek başına taşıdı.", "Bu sözler ona çok ağır geldi.", "Kapının önünde ağır bir kutu duruyordu.", "Demir, tahtadan daha ağırdır."], "B",
    "B'de “ağır” sözcüğü “incitici, kırıcı” anlamındadır; bu mecaz anlamdır. Diğer cümlelerde sözcük “tartıda çok çeken” gerçek anlamıyla kullanılmıştır."),
  mc("Cümlenin Ögeleri", 2, "“Ali kitabı dün okudu.” cümlesinin öge dizilişi hangisidir?",
    ["Özne – nesne – zarf tümleci – yüklem", "Özne – yer tamlayıcısı – zarf tümleci – yüklem", "Nesne – özne – zarf tümleci – yüklem", "Özne – nesne – yer tamlayıcısı – yüklem"], "A",
    "Yüklem “okudu”. Okuyan kim? “Ali” (özne). Neyi okudu? “kitabı” (belirtili nesne). Ne zaman? “dün” (zarf tümleci)."),
  fill("Noktalama İşaretleri", 1, "Sıralı cümleleri birbirinden ayırmak için ___ kullanılır.", "virgül",
    "Yazım kılavuzuna göre sıralı cümleler birbirinden virgülle ayrılır: “Eve geldi, çantasını bıraktı, yemeğe oturdu.”"),
  tf("Yazım Kuralları", 2, "“Sende mi geleceksin?” cümlesinde yazım yanlışı yoktur.", "Y",
    "Buradaki “de” “da/de” bağlacıdır (“sen de” = “sen bile, sen dahi”) ve ayrı yazılır: “Sen de mi geleceksin?” Cümlede yazım yanlışı vardır."),
] };

const FEN_8: SampleSet = { subject: "Fen Bilimleri", grade: "8", questions: [
  mc("Mevsimler ve İklim", 1, "Dünya'da mevsimlerin oluşmasının temel nedeni hangisidir?",
    ["Dünya'nın Güneş'e uzaklığının değişmesi", "Dünya'nın kendi ekseni etrafında dönmesi", "Ay'ın Dünya etrafında dolanması", "Dünya'nın dönme ekseninin eğik olması"], "D",
    "Eksen eğikliği ve Dünya'nın Güneş etrafında dolanması, güneş ışınlarının yıl boyunca farklı açılarla gelmesine yol açar. Kendi ekseni etrafında dönme gece-gündüzü oluşturur; uzaklık değişimi mevsimlerin nedeni değildir."),
  mc("Basınç", 2, "Ağırlığı 600 N olan bir kutu 2 m²'lik yüzeyi üzerine konuluyor. Kutunun zemine uyguladığı basınç kaç Pa'dır?", ["150", "300", "600", "1200"], "B",
    "Katı basıncı P = F / S = 600 N / 2 m² = 300 Pa."),
  mc("DNA ve Genetik Kod", 2, "DNA'nın yapısındaki nükleotitlerde aşağıdakilerden hangisi **bulunmaz**?", ["Fosfat", "Deoksiriboz şekeri", "Urasil bazı", "Timin bazı"], "C",
    "DNA nükleotitlerinde fosfat, deoksiriboz şekeri ve A, T, G, C bazları bulunur. Urasil RNA'ya özgü bir bazdır."),
  mc("Madde ve Endüstri", 1, "Mavi turnusol kâğıdını kırmızıya çeviren maddeler nasıl adlandırılır?", ["Asit", "Baz", "Tuz", "Nötr madde"], "A",
    "Asitler mavi turnusolü kırmızıya, bazlar kırmızı turnusolü maviye çevirir."),
  tf("Basit Makineler", 2, "Basit makineler işten kazanç sağlar.", "Y",
    "Basit makineler kuvvetten ya da yoldan kazanç sağlayabilir; ancak işten kazanç sağlamaz. Kuvvetten kazanılan kadar yoldan kaybedilir."),
] };

const INKILAP_8: SampleSet = { subject: "T.C. İnkılap Tarihi", grade: "8", questions: [
  mc("Bir Kahraman Doğuyor", 1, "Mustafa Kemal hangi şehirde doğmuştur?", ["İstanbul", "Selanik", "Manastır", "Sofya"], "B",
    "Mustafa Kemal 1881'de Selanik'te doğmuştur. Manastır'da askerî idadiyi okumuş, Sofya'da ataşemiliter olarak görev yapmıştır."),
  mc("Millî Uyanış: Bağımsızlık Yolunda Atılan Adımlar", 2, "“Milletin istiklalini yine milletin azim ve kararı kurtaracaktır.” ifadesi hangi belgede yer alır?",
    ["Havza Genelgesi", "Erzurum Kongresi kararları", "Misak-ı Millî", "Amasya Genelgesi"], "D",
    "Bu ifade Amasya Genelgesi'nin (22 Haziran 1919) maddelerindendir; Millî Mücadele'nin gerekçesini, amacını ve yöntemini ortaya koyar."),
  mc("Millî Bir Destan: Ya İstiklal Ya Ölüm!", 2, "Sakarya Meydan Muharebesi'nin ardından TBMM, Mustafa Kemal'e hangi unvanı vermiştir?",
    ["Başkomutan", "Gazi ve Mareşal", "Atatürk", "Cumhurbaşkanı"], "B",
    "Sakarya zaferinden sonra TBMM, Mustafa Kemal'e Gazi unvanını ve mareşal rütbesini verdi. Başkomutanlık yetkisi savaştan önce, Atatürk soyadı 1934'te verilmiştir."),
  mc("Atatürkçülük ve Çağdaşlaşan Türkiye", 1, "Halifelik hangi yıl kaldırılmıştır?", ["1922", "1923", "1924", "1925"], "C",
    "Halifelik 3 Mart 1924'te TBMM kararıyla kaldırılmıştır. 1922'de saltanat kaldırılmış, 1923'te cumhuriyet ilan edilmiştir."),
  mc("Atatürk Dönemi Türk Dış Politikası", 2, "Hatay'ın Türkiye'ye katılması hangi yıl gerçekleşmiştir?", ["1936", "1937", "1938", "1939"], "D",
    "Hatay 1938'de bağımsız bir devlet oldu; Hatay Meclisi'nin kararıyla 1939'da Türkiye'ye katıldı."),
] };

/* ---------------------------------------------- Örnek Lise ---------------------------------------------- */

const FIZIK_12: SampleSet = { subject: "Fizik", grade: "12", questions: [
  mc("Çembersel Hareket", 2, "Yarıçapı 2 m olan çembersel yörüngede 4 m/s sabit süratle dolanan cismin merkezcil ivmesi kaç m/s²'dir?", ["1", "2", "4", "8", "16"], "D",
    "Merkezcil ivme a = v² / r = 4² / 2 = 16 / 2 = 8 m/s²."),
  mc("Basit Harmonik Hareket", 2, "Basit sarkacın periyodu aşağıdakilerden hangisine **bağlı değildir**?",
    ["İpin uzunluğu", "Yerçekimi ivmesi", "Sarkaç kütlesi", "Sarkacın bulunduğu gezegen", "Sarkacın bulunduğu yükseklik"], "C",
    "Küçük açılarda T = 2π√(L / g). Periyot ip uzunluğuna ve g'ye bağlıdır; gezegen ve yükseklik g'yi değiştirir. Kütle formülde yer almaz."),
  mc("Dalga Mekaniği", 2, "Ses kaynağı durgun bir gözlemciye yaklaşırken gözlemcinin algıladığı ses için ne söylenebilir?",
    ["Frekansı büyük algılanır", "Frekansı küçük algılanır", "Frekansı değişmez", "Dalga boyu büyük algılanır", "Sesin hızı azalır"], "A",
    "Doppler olayı: kaynak yaklaşırken dalga tepeleri sıkışır, algılanan dalga boyu küçülür ve frekans büyür. Sesin ortamdaki hızı değişmez."),
  mc("Atom Fiziğine Giriş ve Radyoaktivite", 3, "Yarı ömrü 5 gün olan radyoaktif bir maddenin 80 gramlık örneğinin 15 gün sonunda kaç gramı bozunmuş olur?",
    ["10", "20", "40", "60", "70"], "E",
    "15 gün = 3 yarı ömür. Kalan: 80 → 40 → 20 → 10 g. Bozunan: 80 − 10 = 70 g."),
  mc("Modern Fizik", 3, "Fotoelektrik olayda metal yüzeye eşik frekansından büyük frekansta ışık düşürülüyor. Frekans sabit tutulup ışığın şiddeti artırılırsa ne olur?",
    ["Sökülen elektronların maksimum kinetik enerjisi artar", "Eşik frekansı azalır", "Metalin bağlanma enerjisi artar", "Sökülen elektron sayısı artar", "Elektron sökülmesi durur"], "D",
    "Şiddet birim zamanda gelen foton sayısını artırır; daha çok elektron sökülür. Maksimum kinetik enerji yalnız frekansa bağlıdır; eşik frekansı ve bağlanma enerjisi metale özgüdür."),
  tf("Modern Fiziğin Teknolojideki Uygulamaları", 1, "Süper iletkenler, kritik sıcaklığın altında elektrik akımına sıfır direnç gösterir.", "D",
    "Süper iletken bir madde kritik sıcaklığın altına soğutulduğunda elektriksel direnci sıfıra düşer; ifade doğrudur."),
] };

const MATEMATIK_TYT: SampleSet = { subject: "Matematik", grade: "TYT", questions: [
  mc("Rasyonel Sayılar", 1, "2/3 + 1/6 işleminin sonucu kaçtır?", ["1/2", "2/3", "3/4", "5/6", "1"], "D",
    "Paydalar 6'da eşitlenir: 4/6 + 1/6 = 5/6."),
  mc("Problemler", 2, "Bir sayının %30'u 45 ise bu sayı kaçtır?", ["60", "90", "120", "135", "150"], "E",
    "x · 30/100 = 45 ⇒ x = 45 · 100 / 30 = 150."),
  mc("Mutlak Değer", 2, "|x − 3| = 5 denklemini sağlayan x değerlerinin toplamı kaçtır?", ["−2", "3", "6", "8", "10"], "C",
    "x − 3 = 5 ⇒ x = 8; x − 3 = −5 ⇒ x = −2. Toplam 8 + (−2) = 6."),
  mc("Permütasyon, Kombinasyon ve Olasılık", 2, "5 kişilik bir gruptan 2 kişilik bir temsilci ekibi kaç farklı şekilde seçilebilir?", ["5", "10", "20", "25", "32"], "B",
    "Seçimde sıra önemli değildir: C(5, 2) = 5 · 4 / 2 = 10. (20, sıranın önemli olduğu sayımdır.)"),
  mc("EBOB - EKOK", 1, "24 ile 36 sayılarının EBOB'u kaçtır?", ["12", "18", "24", "36", "72"], "A",
    "24 = 2³ · 3, 36 = 2² · 3². Ortak asal çarpanların en küçük üsleri: 2² · 3 = 12. (72, EKOK'tur.)"),
  mc("Oran - Orantı", 2, "Aynı hızda çalışan 3 işçi bir işi 12 günde bitiriyor. Aynı hızda çalışan 4 işçi bu işi kaç günde bitirir?", ["6", "8", "9", "12", "16"], "C",
    "İşçi sayısı ile gün sayısı ters orantılıdır: 3 · 12 = 4 · x ⇒ x = 9."),
  fill("Köklü Sayılar", 1, "√50 ifadesi ___√2 biçiminde yazılır.", "5",
    "50 = 25 · 2 olduğundan √50 = √25 · √2 = 5√2."),
] };

const TURKCE_TYT: SampleSet = { subject: "Türkçe", grade: "TYT", questions: [
  mc("Sözcükte Anlam", 2, "Aşağıdaki cümlelerin hangisinde “açmak” sözcüğü “başlatmak” anlamında kullanılmıştır?",
    ["Pencereyi açınca içeri serin bir rüzgâr doldu.", "Toplantıyı müdür kısa bir konuşmayla açtı.", "Bu renk yüzünü biraz açmış.", "Çiçekler sabah erken saatlerde açtı.", "Kapıyı anahtarla zorlukla açtı."], "B",
    "B'de “toplantıyı açmak” toplantıyı başlatmak demektir. A ve E'de “kapalı bir şeyi açık duruma getirmek”, C'de “aydınlık göstermek”, D'de “çiçeklenmek” anlamı vardır."),
  mc("Yazım Kuralları", 2, "Aşağıdaki cümlelerin hangisinde yazım yanlışı **vardır**?",
    ["Bu kitabı da okumalısın.", "Herkes bir şeyler söyledi.", "Toplantıya sende katılmalısın.", "Yarın akşam size uğrarız.", "Her şey yolunda gidiyor."], "C",
    "C'deki “de” bağlaçtır ve ayrı yazılmalıdır: “Toplantıya sen de katılmalısın.” Diğer cümlelerde yazım yanlışı yoktur."),
  mc("Anlatım Bozuklukları", 3, "Aşağıdaki cümlelerin hangisinde gereksiz sözcük kullanımından kaynaklanan bir anlatım bozukluğu vardır?",
    ["Kısa bir süre sonra toplantı başladı.", "Gelecek hafta yeni bir proje başlatacağız.", "Sabah erkenden yola çıktık.", "Yaklaşık on kadar öğrenci sınava girmedi.", "Sorunu birlikte çözmeye karar verdik."], "D",
    "“Yaklaşık” ve “kadar” aynı anlamı taşır; biri gereksizdir: “Yaklaşık on öğrenci…” ya da “On kadar öğrenci…”."),
  mc("Paragraf", 2,
    "Okumak, insanın kendi hayatının dar sınırlarından çıkıp başka hayatlara konuk olmasıdır. Bir romanın sayfalarında başka bir şehirde dolaşır, başka bir yüzyılın insanlarıyla konuşuruz. Bu yüzden çok okuyan insan, tek bir hayata sığmayacak kadar zengin bir deneyime sahip olur.\n\nBu parçada asıl anlatılmak istenen aşağıdakilerden hangisidir?",
    ["Romanlar tarihî olayları doğru biçimde anlatır.", "Çok okuyan insan daha fazla seyahat eder.", "Başka şehirleri tanımak için roman okumak gerekir.", "Okuma alışkanlığı küçük yaşta kazanılır.", "Okumak, insanın deneyimini kendi hayatının ötesine taşır."], "E",
    "Parça, okumanın insanı başka hayatlara taşıdığını ve deneyimini zenginleştirdiğini anlatır; son cümle bu düşünceyi özetler. Diğer seçenekler parçada yer almaz ya da parçanın ayrıntılarını yanlış genelleştirir."),
] };

const MATEMATIK_9: SampleSet = { subject: "Matematik", grade: "9", questions: [
  mc("Önermeler ve Bileşik Önermeler", 2, "p: “7 bir asal sayıdır.”\nq: “4 bir tek sayıdır.”\nBuna göre aşağıdakilerden hangisi doğrudur?",
    ["p ∧ q doğrudur.", "p ∨ q yanlıştır.", "p ⇒ q doğrudur.", "q ⇒ p doğrudur.", "p′ doğrudur."], "D",
    "p doğru (1), q yanlış (0). p ∧ q = 0, p ∨ q = 1, p ⇒ q = 1 ⇒ 0 = 0, q ⇒ p = 0 ⇒ 1 = 1, p′ = 0. Yalnız q ⇒ p doğrudur."),
  mc("Kümelerde Temel Kavramlar", 1, "A = {1, 2, 3} kümesinin kaç tane öz alt kümesi vardır?", ["3", "6", "7", "8", "9"], "C",
    "n elemanlı kümenin alt küme sayısı 2ⁿ = 2³ = 8'dir. Öz alt kümeler kümenin kendisi dışındakilerdir: 8 − 1 = 7."),
  mc("Mutlak Değer", 3, "|2x − 1| < 5 eşitsizliğini sağlayan kaç tam sayı vardır?", ["3", "4", "5", "6", "7"], "B",
    "−5 < 2x − 1 < 5 ⇒ −4 < 2x < 6 ⇒ −2 < x < 3. Tam sayılar −1, 0, 1, 2: toplam 4 tane."),
  mc("Üçgende Açılar", 1, "Bir üçgenin iki iç açısı 50° ve 70°'dir. Üçüncü köşedeki dış açı kaç derecedir?", ["60", "100", "110", "120", "130"], "D",
    "Bir dış açı, kendisine komşu olmayan iki iç açının toplamına eşittir: 50° + 70° = 120°. (Üçüncü iç açı 60°'dir, dış açısı 180° − 60° = 120°.)"),
  mc("Merkezî Eğilim ve Yayılım Ölçüleri", 2, "4, 7, 7, 9, 13 veri grubunun aritmetik ortalaması ile ortancasının toplamı kaçtır?", ["13", "14", "15", "16", "17"], "C",
    "Ortalama (4 + 7 + 7 + 9 + 13) / 5 = 40 / 5 = 8. Sıralı verinin ortadaki değeri (ortanca) 7. Toplam 8 + 7 = 15."),
  open("Dik Üçgen ve Pisagor Bağıntısı", 3, "13 m uzunluğundaki bir merdiven duvara dayanmıştır. Merdivenin alt ucu duvardan 5 m uzaktadır. Merdivenin üst ucu yerden kaç m yüksektedir? Çözümünüzü yazınız.", "12 m",
    "Duvar, yer ve merdiven dik üçgen oluşturur; merdiven hipotenüstür. h² + 5² = 13² ⇒ h² = 169 − 25 = 144 ⇒ h = 12 m."),
] };

const FIZIK_9: SampleSet = { subject: "Fizik", grade: "9", questions: [
  mc("Fizik Bilimine Giriş", 1, "Aşağıdakilerden hangisi temel büyüklüktür?", ["Kuvvet", "Hız", "Enerji", "Basınç", "Kütle"], "E",
    "SI'da yedi temel büyüklük vardır: uzunluk, kütle, zaman, elektrik akımı, sıcaklık, madde miktarı ve ışık şiddeti. Kuvvet, hız, enerji ve basınç türetilmiş büyüklüklerdir."),
  mc("Madde ve Özkütle", 2, "Kütlesi 60 g, hacmi 20 cm³ olan bir cismin özkütlesi kaç g/cm³'tür?", ["3", "12", "40", "80", "1200"], "A",
    "Özkütle d = m / V = 60 g / 20 cm³ = 3 g/cm³."),
  mc("İş, Güç ve Enerji", 2, "Kütlesi 2 kg olan bir cisim 4 m/s süratle hareket etmektedir. Cismin kinetik enerjisi kaç J'dür?", ["8", "16", "24", "32", "64"], "B",
    "Ek = ½ · m · v² = ½ · 2 · 4² = 16 J."),
  mc("Newton'ın Hareket Yasaları", 2, "Sürtünmesiz yatay düzlemde duran 4 kg kütleli cisme 20 N büyüklüğünde yatay kuvvet uygulanıyor. Cismin ivmesi kaç m/s²'dir?", ["2", "4", "5", "16", "80"], "C",
    "Newton'ın ikinci yasası: a = F / m = 20 N / 4 kg = 5 m/s²."),
  tf("Elektrik Yükleri", 1, "Aynı cins elektrik yüküyle yüklü iki cisim birbirini iter.", "D",
    "Aynı cins yükler birbirini iter, zıt cins yükler birbirini çeker; ifade doğrudur."),
  fill("Isı ve Sıcaklık", 1, "SI birim sisteminde ısının birimi ___ olarak kabul edilir.", "joule",
    "Isı bir enerji türüdür; SI'daki birimi joule (J)'dür. Kalori de kullanılır ama SI birimi değildir."),
] };

const BIYOLOJI_9: SampleSet = { subject: "Biyoloji", grade: "9", questions: [
  mc("Canlıların Ortak Özellikleri", 1, "Aşağıdakilerden hangisi bütün canlıların ortak özelliklerinden biri **değildir**?",
    ["Hücreden oluşma", "Üreme", "Fotosentez yapma", "Metabolizma", "Uyarılara tepki verme"], "C",
    "Fotosentezi yalnız bitkiler, algler ve bazı bakteriler yapar. Hücreden oluşma, üreme, metabolizma ve uyarılara tepki bütün canlılarda vardır."),
  mc("Canlıların Temel Bileşenleri", 2, "Enzimlerin yapısını temel olarak hangi organik molekül oluşturur?", ["Karbonhidrat", "Yağ", "Nükleik asit", "Vitamin", "Protein"], "E",
    "Enzimler biyolojik katalizörlerdir ve büyük çoğunluğu proteinden yapılmıştır. Bazı enzimler yardımcı kısım olarak vitamin içerebilir."),
  mc("Hücre", 2, "Aşağıdaki canlılardan hangisinin hücresinde zarla çevrili çekirdek **bulunmaz**?", ["Bakteri", "Maya mantarı", "Amip", "Öglena", "Kurbağa"], "A",
    "Bakteriler prokaryottur; kalıtım maddeleri zarla çevrili bir çekirdek içinde değildir. Diğerleri ökaryot canlılardır."),
  mc("Canlıların Sınıflandırılması", 1, "Canlıların sınıflandırılmasında kullanılan en küçük birim hangisidir?", ["Âlem", "Tür", "Takım", "Şube", "Cins"], "B",
    "Sınıflandırma basamakları büyükten küçüğe âlem, şube, sınıf, takım, aile, cins ve türdür. En küçük birim türdür."),
  tf("Hücre", 1, "Hücre zarı seçici geçirgen bir yapıya sahiptir.", "D",
    "Hücre zarı bazı maddelerin geçişine izin verip bazılarını engeller; bu özelliğe seçici geçirgenlik denir."),
] };

/** Yapay zekâ yazmış gibi kaydedilir: soru havuzunda "Onay bekleyen" listesini doldurur. */
const BILISIM_9: SampleSet = { subject: "Bilişim Teknolojileri", grade: "9", ai: true, questions: [
  mc("Bilgisayar sistemleri ve donanım", 1, "Bilgisayar kapatıldığında içindeki veriler silinen geçici bellek hangisidir?", ["RAM", "ROM", "Sabit disk", "USB bellek"], "A",
    "RAM (rastgele erişimli bellek) çalışan programların verisini geçici olarak tutar ve elektrik kesilince içeriği silinir. ROM, sabit disk ve USB bellek veriyi kalıcı olarak saklar."),
  mc("Bilgi güvenliği ve dijital vatandaşlık", 1, "Aşağıdaki parolalardan hangisi en güçlüdür?", ["123456", "Kd7!pR2#vL", "ahmet2009", "qwerty12"], "B",
    "Güçlü parola uzun olur; büyük-küçük harf, rakam ve sembol içerir; ad, doğum yılı ya da klavye dizisi gibi tahmin edilebilir bilgiler içermez."),
  mc("Algoritma ve akış şeması", 2, "Akış şemalarında “Başla” ve “Bitir” adımları hangi şekille gösterilir?", ["Dikdörtgen", "Paralelkenar", "Eşkenar dörtgen", "Elips (oval)"], "D",
    "Başla / Bitir elips (oval) ile, işlem dikdörtgenle, giriş-çıkış paralelkenarla, karar eşkenar dörtgenle gösterilir."),
  mc("İşletim sistemleri", 1, "Aşağıdakilerden hangisi bir işletim sistemidir?", ["Kelime işlemci", "Web tarayıcı", "Linux", "Hesap tablosu"], "C",
    "Linux bir işletim sistemidir. Kelime işlemci, web tarayıcı ve hesap tablosu işletim sistemi üzerinde çalışan uygulama yazılımlarıdır."),
  fill("Hesap tablosu", 1, "Hesap tablosu programlarında formüller ___ işaretiyle başlar.", "=",
    "Hücreye yazılan ifadenin hesaplanması için “=” işaretiyle başlaması gerekir; örneğin =A1+B1."),
] };

const PROGRAMLAMA_10: SampleSet = { subject: "Programlama", grade: "10", questions: [
  mc("Operatörler", 1, "Python'da 17 % 5 ifadesinin sonucu kaçtır?", ["2", "3", "3.4", "12"], "A",
    "% (mod) operatörü bölümden kalanı verir: 17 = 5 · 3 + 2, kalan 2. 3 tam bölüm (17 // 5), 3.4 ise 17 / 5'tir."),
  mc("Döngüler", 2, "for i in range(1, 6):\n    print(i)\n\nYukarıdaki döngü ekrana kaç sayı yazdırır?", ["4", "5", "6", "7"], "B",
    "range(1, 6) 1'den başlar, 6'ya kadar (6 dahil değil) gider: 1, 2, 3, 4, 5. Beş sayı yazdırılır."),
  mc("Diziler", 2, "Python'da liste = [10, 20, 30, 40] ise liste[2] ifadesinin değeri nedir?", ["10", "20", "30", "40"], "C",
    "Liste indisleri 0'dan başlar: liste[0] = 10, liste[1] = 20, liste[2] = 30."),
  mc("Değişkenler ve veri türleri", 1, "Python'da type(3.5) ifadesinin sonucu hangi veri türünü gösterir?", ["bool", "int", "str", "float"], "D",
    "3.5 ondalıklı bir sayıdır; Python'da ondalıklı sayılar float türündedir."),
  open("Koşul yapıları", 2, "Kullanıcıdan bir tam sayı alıp sayının tek mi çift mi olduğunu ekrana yazan bir Python programı yazınız.",
    "sayi = int(input(\"Bir sayı girin: \"))\nif sayi % 2 == 0:\n    print(\"Çift\")\nelse:\n    print(\"Tek\")",
    "Sayının 2'ye bölümünden kalan 0 ise sayı çifttir, değilse tektir. input ile alınan metin int ile tam sayıya çevrilir; if-else ile iki durum ayrılır."),
] };

/* -------------------------------------------- Örnek Ortaokul -------------------------------------------- */

const FEN_7: SampleSet = { subject: "Fen Bilimleri", grade: "7", questions: [
  mc("Güneş Sistemi ve Ötesi", 1, "Güneş'e en yakın gezegen hangisidir?", ["Venüs", "Merkür", "Mars", "Dünya"], "B",
    "Güneş'e yakından uzağa gezegenler: Merkür, Venüs, Dünya, Mars, Jüpiter, Satürn, Uranüs, Neptün."),
  mc("Hücre ve Bölünmeler", 2, "Aşağıdakilerden hangisi bitki hücresinde bulunup hayvan hücresinde **bulunmaz**?", ["Hücre zarı", "Mitokondri", "Çekirdek", "Hücre duvarı"], "D",
    "Hücre duvarı (ve kloroplast) bitki hücresine özgüdür. Hücre zarı, mitokondri ve çekirdek her iki hücrede de bulunur."),
  tf("Hücre ve Bölünmeler", 2, "Mitoz bölünme sonucunda kromozom sayısı ana hücreyle aynı olan iki yeni hücre oluşur.", "D",
    "Mitozda bir hücreden, ana hücreyle aynı sayıda kromozom taşıyan iki yeni hücre oluşur; ifade doğrudur."),
  mc("Saf Madde ve Karışımlar", 1, "Aşağıdakilerden hangisi homojen bir karışımdır?", ["Tuzlu su", "Zeytinyağlı su", "Kumlu su", "Ayran"], "A",
    "Tuz suda çözünür ve karışımın her yerinde aynı özellik görülür; bu bir çözeltidir (homojen karışım). Diğerlerinde bileşenler ayırt edilebilir (heterojen)."),
  mc("Elektrik Devreleri", 2, "Özdeş ampullerin seri bağlandığı bir devreye, pil değiştirilmeden aynı özdeş ampulden bir tane daha seri bağlanırsa ampullerin parlaklığı nasıl değişir?",
    ["Artar", "Değişmez", "Azalır", "Ampuller söner"], "C",
    "Seri bağlı ampul sayısı arttıkça devrenin toplam direnci artar, akım azalır; her ampulün parlaklığı azalır. Devre tamamlandığı için ampuller sönmez."),
  fill("Işığın Madde ile Etkileşimi", 1, "Beyaz ışık altında bütün renkleri soğuran bir cisim ___ renkte görünür.", "siyah",
    "Cisim hiçbir rengi yansıtmazsa göze ışık ulaşmaz ve cisim siyah görünür. Bütün renkleri yansıtan cisim beyaz görünür."),
] };

const MATEMATIK_7: SampleSet = { subject: "Matematik", grade: "7", questions: [
  mc("Tam Sayılarla İşlemler", 1, "(−3) · (−4) + (−5) işleminin sonucu kaçtır?", ["−17", "−7", "7", "17"], "C",
    "Önce çarpma yapılır: (−3) · (−4) = 12. Sonra 12 + (−5) = 7."),
  mc("Eşitlik ve Denklem", 1, "2x + 5 = 17 denklemini sağlayan x değeri kaçtır?", ["6", "8", "11", "22"], "A",
    "Her iki taraftan 5 çıkarılır: 2x = 12. Her iki taraf 2'ye bölünür: x = 6."),
  mc("Yüzdeler", 1, "Fiyatı 120 TL olan bir ürüne %20 indirim yapılıyor. Ürünün indirimli fiyatı kaç TL'dir?", ["24", "96", "100", "144"], "B",
    "İndirim miktarı 120 · 20/100 = 24 TL. İndirimli fiyat 120 − 24 = 96 TL."),
  mc("Çokgenler", 2, "Bir altıgenin iç açılarının ölçüleri toplamı kaç derecedir?", ["360", "540", "720", "1080"], "C",
    "n kenarlı çokgende iç açılar toplamı (n − 2) · 180° = (6 − 2) · 180° = 720°."),
  mc("Çember ve Daire", 2, "Yarıçapı 3 cm olan dairenin alanı kaç cm²'dir? (π = 3 alınız)", ["9", "18", "24", "27"], "D",
    "Dairenin alanı π · r² = 3 · 3² = 27 cm². (18, çemberin uzunluğudur: 2 · π · r.)"),
  tf("Oran ve Orantı", 1, "Bir kalemin fiyatı sabitken alınan kalem sayısı ile ödenen para doğru orantılıdır.", "D",
    "Kalem sayısı kaç katına çıkarsa ödenen para da o kadar katına çıkar; oranları sabittir. İfade doğrudur."),
] };

/* --------------------------------------------- Örnek Dahili --------------------------------------------- */

const TECVID: SampleSet = { subject: "Tecvid", grade: "Seviye-2", questions: [
  mc("Tecvidin tarifi, mevzuu ve gayesi", 1, "“Tecvid” kelimesinin sözlük anlamı nedir?", ["Güzelleştirmek, iyi yapmak", "Ezberlemek", "Tercüme etmek", "Yüksek sesle okumak"], "A",
    "Tecvid sözlükte “güzelleştirmek, bir işi iyi ve sağlam yapmak” demektir. Terim olarak Kur'ân'ı harflerin mahreç ve sıfatlarına uygun okumaktır."),
  mc("Medd-i muttasıl", 2, "Med harfinden sonra aynı kelimede hemze gelirse hangi med oluşur?", ["Medd-i tabiî", "Medd-i munfasıl", "Medd-i muttasıl", "Medd-i ârız"], "C",
    "Med harfi ile hemze aynı kelimede ise medd-i muttasıl, ayrı kelimelerde ise medd-i munfasıl olur."),
  mc("İzhar", 2, "Tenvin veya nûn-u sâkinden sonra halk harflerinden biri gelirse hangi kural uygulanır?", ["İhfâ", "İklâb", "İdğâm", "İzhar"], "D",
    "Halk (boğaz) harfleri altı tanedir: hemze, hâ, ayn, hâ (ح), ğayn, hı. Bunlardan önce tenvin ve nûn-u sâkin açıkça okunur; buna izhar denir."),
  mc("İklâb", 2, "Tenvin veya nûn-u sâkinden sonra hangi harf gelirse iklâb yapılır?", ["Mîm (م)", "Bâ (ب)", "Nûn (ن)", "Vâv (و)"], "B",
    "Tenvin veya nûn-u sâkinden sonra bâ gelirse nûn sesi mîme çevrilerek ğunneli okunur; buna iklâb denir."),
  mc("Tenvin ve nûn-u sâkin: ihfâ", 2, "İhfâ harflerinin sayısı kaçtır?", ["4", "6", "10", "15"], "D",
    "Tenvin ve nûn-u sâkinden sonra gelen 28 harften izhar (6), idğam (6) ve iklâb (1) harfleri dışında kalan 15 harf ihfâ harfidir."),
  fill("Kalkale", 1, "Kalkale harfleri ___ tanedir.", "5",
    "Kalkale harfleri “kutbu cedd” sözünde toplanan beş harftir: kâf (ق), tı (ط), bâ (ب), cîm (ج), dâl (د)."),
  tf("İdğâm-ı bilâ ğunne", 2, "Tenvin veya nûn-u sâkinden sonra lâm (ل) veya râ (ر) gelirse ğunnesiz idğam yapılır.", "D",
    "Lâm ve râ harflerinde tenvin ve nûn-u sâkin sonraki harfe ğunnesiz katılır; buna idğâm-ı bilâ ğunne denir."),
] };

const ILMIHAL: SampleSet = { subject: "İlmihal", grade: "Seviye-1", questions: [
  mc("İmanın şartları", 1, "İmanın şartları kaç tanedir?", ["4", "5", "6", "7"], "C",
    "Allah'a, meleklere, kitaplara, peygamberlere, ahiret gününe, kadere ve kazaya iman olmak üzere altı tanedir."),
  mc("Abdest", 1, "Hanefî mezhebine göre abdestin farzları kaç tanedir?", ["3", "4", "5", "6"], "B",
    "Yüzü yıkamak, kolları dirseklerle birlikte yıkamak, başın dörtte birini meshetmek ve ayakları topuklarla birlikte yıkamak: dört farz."),
  mc("Gusül", 2, "Hanefî mezhebine göre aşağıdakilerden hangisi guslün farzlarından **değildir**?", ["Ağza su vermek", "Burna su vermek", "Bütün vücudu yıkamak", "Niyet etmek"], "D",
    "Hanefîlere göre guslün farzı üçtür: ağza su vermek, burna su vermek ve bütün bedeni yıkamak. Niyet guslün sünnetlerindendir."),
  mc("Beş vakit namaz", 1, "Sabah namazının farzı kaç rekâttır?", ["2", "3", "4", "5"], "A",
    "Sabah namazı 2 rekât sünnet ve 2 rekât farzdan oluşur."),
  tf("Namazın farzları", 1, "Namazın farzları, namazın dışındaki ve içindeki farzlarla birlikte on iki tanedir.", "D",
    "Namazın dışındaki farzlar (şartları) altı, içindeki farzlar (rükünleri) altı tanedir; toplam on ikidir."),
  fill("Teyemmüm", 2, "Hanefî mezhebine göre teyemmümün farzları niyet ve ___ olmak üzere iki tanedir.", "mesh",
    "Teyemmümün farzları niyet etmek ve temiz toprağa vurulan ellerle yüzü ve kolları meshetmektir."),
  mc("Oruç", 1, "Aşağıdakilerden hangisi orucu bozar?", ["Unutarak yemek yemek", "Gusül abdesti almak", "Bilerek su içmek", "Gül kokusu koklamak"], "C",
    "Oruçlu olduğunu bilerek yemek ya da içmek orucu bozar. Unutarak yemek, gusül almak ve koku koklamak orucu bozmaz."),
] };

const ISLAM_TARIHI: SampleSet = { subject: "İslam Tarihi", grade: "Seviye-1", questions: [
  mc("Doğumu ve çocukluğu", 1, "Peygamberimiz Hz. Muhammed hangi yıl doğmuştur?", ["571", "610", "622", "632"], "A",
    "Peygamberimiz 571 yılında Mekke'de doğdu. 610 ilk vahiy, 622 hicret, 632 vefat yılıdır."),
  mc("Peygamberlik ve Mekke dönemi", 1, "İlk vahyin geldiği yer neresidir?", ["Sevr mağarası", "Hira mağarası", "Kâbe", "Kuba Mescidi"], "B",
    "İlk vahiy 610 yılında Nur dağındaki Hira mağarasında geldi. Sevr mağarası hicret sırasında saklanılan yerdir."),
  mc("Hicret ve Medine dönemi", 2, "Mekke'den Medine'ye hicret hangi yıl gerçekleşmiştir?", ["610", "615", "622", "630"], "C",
    "Hicret 622 yılında gerçekleşti ve hicrî takvimin başlangıcı kabul edildi. 615 Habeşistan'a ilk hicret, 630 Mekke'nin fethidir."),
  tf("Gazveler ve Mekke'nin fethi", 2, "Mekke'nin fethi, Bedir Savaşı'ndan önce gerçekleşmiştir.", "Y",
    "Bedir Savaşı 624'te, Mekke'nin fethi 630'da gerçekleşti. Fetih Bedir'den sonradır; ifade yanlıştır."),
  mc("Dört Halife Dönemi", 1, "Dört halifeden ilki kimdir?", ["Hz. Ömer", "Hz. Osman", "Hz. Ali", "Hz. Ebû Bekir"], "D",
    "Dört halife sırasıyla Hz. Ebû Bekir, Hz. Ömer, Hz. Osman ve Hz. Ali'dir."),
  fill("Doğumu ve çocukluğu", 1, "Peygamberimizin çocukluğunda yanında kaldığı süt annesinin adı ___ olarak bilinir.", "Halime",
    "Peygamberimiz çocukluğunun ilk yıllarını Benî Sa'd kabilesinden süt annesi Halime'nin yanında geçirdi."),
] };

const KURAN: SampleSet = { subject: "Kur'ân-ı Kerîm", grade: "Seviye-1", questions: [
  mc("Kur'ân'ın bölümleri", 1, "Kur'ân-ı Kerîm kaç sureden oluşur?", ["30", "99", "114", "6236"], "C",
    "Kur'ân-ı Kerîm 114 sureden oluşur. 30 cüz sayısıdır; 6236 yaygın kabul gören âyet sayısıdır."),
  mc("Kur'ân'ın bölümleri", 1, "Kur'ân-ı Kerîm'in ilk suresi hangisidir?", ["Bakara", "Fâtiha", "İhlâs", "Nâs"], "B",
    "Mushafta ilk sure Fâtiha'dır; en uzun sure olan Bakara ikinci suredir."),
  mc("Harfler ve harekeler", 1, "Harfe “i” sesi veren hareke hangisidir?", ["Üstün", "Ötre", "Cezm", "Esre"], "D",
    "Üstün (fetha) “e / a”, esre (kesra) “i / ı”, ötre (damme) “u / ü” sesi verir. Cezm harfi harekesiz (sâkin) okutur."),
  tf("Cezm ve şedde", 1, "Şeddeli harf, biri sâkin biri harekeli olmak üzere iki defa okunur.", "D",
    "Şedde harfi iki kez okutur: ilki kendinden önceki harfe bağlanarak sâkin, ikincisi kendi harekesiyle okunur."),
  mc("Kısa sureler", 1, "Kur'ân-ı Kerîm'in son suresi hangisidir?", ["Nâs", "Felak", "İhlâs", "Kevser"], "A",
    "Mushafın son suresi Nâs'tır (114). Ondan önce Felak (113) ve İhlâs (112) gelir."),
] };

/* -------------------------------------------- Örnek Açık Lise -------------------------------------------- */

const MATEMATIK_AOL: SampleSet = { subject: "Matematik 3", grade: "AÖL", questions: [
  mc("Sıralama ve Seçme", 1, "4 kişi yan yana dizilmiş 4 sandalyeye kaç farklı şekilde oturabilir?", ["4", "12", "16", "24"], "D",
    "Birinci sandalyeye 4, ikinciye 3, üçüncüye 2, dördüncüye 1 kişi oturabilir: 4! = 4 · 3 · 2 · 1 = 24."),
  mc("Basit Olayların Olasılıkları", 1, "İçinde 3 kırmızı ve 5 mavi top bulunan bir torbadan rastgele bir top çekiliyor. Çekilen topun kırmızı olma olasılığı kaçtır?", ["1/8", "3/8", "3/5", "5/8"], "B",
    "Toplam 8 top vardır, 3'ü kırmızıdır. Olasılık 3/8. (3/5 kırmızının maviye oranıdır.)"),
  mc("Fonksiyonlar", 2, "f(x) = 2x + 1 olduğuna göre (f∘f)(1) kaçtır?", ["3", "5", "7", "9"], "C",
    "(f∘f)(1) = f(f(1)). f(1) = 2 · 1 + 1 = 3, f(3) = 2 · 3 + 1 = 7."),
  mc("Polinomlar", 2, "P(x) = x² − 3x + 2 polinomunun x − 1 ile bölümünden kalan kaçtır?", ["0", "1", "2", "3"], "A",
    "Kalan teoremi: P(x)'in x − 1 ile bölümünden kalan P(1)'dir. P(1) = 1 − 3 + 2 = 0."),
  mc("İkinci Dereceden Denklemler", 2, "x² − 5x + 6 = 0 denkleminin kökler çarpımı kaçtır?", ["−6", "−5", "5", "6"], "D",
    "ax² + bx + c = 0 denkleminde kökler çarpımı c / a = 6 / 1 = 6. (Kökler 2 ve 3'tür; toplamları 5'tir.)"),
] };

const BIYOLOJI_AOL: SampleSet = { subject: "Biyoloji 3", grade: "AÖL", questions: [
  mc("Mitoz ve Eşeysiz Üreme", 1, "Mitoz bölünme sonunda bir hücreden kaç yeni hücre oluşur?", ["1", "2", "4", "8"], "B",
    "Mitozda bir ana hücreden, ana hücreyle aynı kromozom sayısına sahip iki yeni hücre oluşur. Mayozda dört hücre oluşur."),
  mc("Mayoz ve Eşeyli Üreme", 2, "Mayoz bölünme sonucunda oluşan hücrelerin kromozom sayısı ana hücreye göre nasıldır?", ["Yarısı kadardır", "Aynıdır", "İki katıdır", "Dört katıdır"], "A",
    "Mayoz bölünmede kromozom sayısı yarıya iner (2n → n). Döllenmeyle yeniden 2n olur; böylece türün kromozom sayısı korunur."),
  mc("Kalıtımın Genel İlkeleri", 3, "Aa genotipli iki birey çaprazlanıyor. Oluşacak bir yavrunun baskın fenotipli olma olasılığı kaçtır?", ["0", "1/4", "1/2", "3/4"], "D",
    "Aa × Aa çaprazlamasında genotipler AA (1/4), Aa (2/4), aa (1/4) olur. AA ve Aa baskın fenotipi gösterir: 1/4 + 2/4 = 3/4."),
  mc("Ekosistem Ekolojisi", 1, "Bir ekosistemde inorganik maddelerden organik madde üreten canlılara ne ad verilir?", ["Üretici", "Tüketici", "Ayrıştırıcı", "Parazit"], "A",
    "Fotosentez ya da kemosentezle inorganik maddelerden organik madde üreten canlılar üreticidir."),
  tf("Ekosistem Ekolojisi", 2, "Besin zincirinde bir basamaktan diğerine aktarılan enerji miktarı artar.", "Y",
    "Her basamakta enerjinin büyük kısmı solunum ve ısı olarak kaybolur; üst basamağa aktarılan enerji azalır. İfade yanlıştır."),
] };

export const SAMPLE_QUESTION_SETS: Record<"lise" | "ortaokul" | "dahili" | "acik", SampleSet[]> = {
  lise: [MATEMATIK_8, TURKCE_8, FEN_8, INKILAP_8, FIZIK_12, MATEMATIK_TYT, TURKCE_TYT, MATEMATIK_9, FIZIK_9, BIYOLOJI_9, BILISIM_9, PROGRAMLAMA_10],
  ortaokul: [MATEMATIK_8, TURKCE_8, FEN_8, INKILAP_8, FEN_7, MATEMATIK_7],
  dahili: [TECVID, ILMIHAL, ISLAM_TARIHI, KURAN],
  acik: [MATEMATIK_AOL, BIYOLOJI_AOL],
};
