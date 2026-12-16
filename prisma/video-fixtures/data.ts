/**
 * Video çekiminde kullanılan örnek kurumun sabit tanımları. Adlar uydurmadır ve yaygın ad / soyadlardan rastgele eşlenir; gerçek kişi ya da kurum adı
 * kullanılmaz. Telefon numarası konmaz (rastgele numara gerçek bir kişiye ait çıkabilir).
 */

export const CLASSES = ["9-A", "10-A", "11-A", "12-A"];
export const STUDENTS_PER_CLASS = 16;

/** Dersler ve öğretmenleri. Ders programı bu sırayla döner; her ders tek öğretmenle bütün sınıflara girer. */
export const SUBJECTS: { name: string; kind: string; teacher: string; branch: string }[] = [
  { name: "Matematik", kind: "SCHOOL", teacher: "Selim Aksoy", branch: "Matematik" },
  { name: "Türk Dili ve Edebiyatı", kind: "SCHOOL", teacher: "Gürkan Ertem", branch: "Edebiyat" },
  { name: "Fizik", kind: "SCHOOL", teacher: "Orhan Tekin", branch: "Fizik" },
  { name: "İngilizce", kind: "SCHOOL", teacher: "Doğukan Uslu", branch: "İngilizce" },
  { name: "Bilişim Teknolojileri", kind: "VOCATIONAL", teacher: "Kaan Erol", branch: "Bilişim" },
  { name: "Kur'an-ı Kerim", kind: "RELIGIOUS", teacher: "Yakup Sezer", branch: "Kur'an-ı Kerim" },
  { name: "Siyer", kind: "RELIGIOUS", teacher: "Bekir Toprak", branch: "Siyer" },
];

/** Etüt mesulleri ve sorumlu oldukları sınıflar (CLASSES içindeki sıra). */
export const MENTORS: { name: string; classes: number[] }[] = [
  { name: "Murat Kocabaş", classes: [0, 1] },
  { name: "Halil Durmaz", classes: [2, 3] },
];

/** Günde dört ders, Pazartesi–Cuma. */
export const PERIODS: [start: string, end: string][] = [
  ["09:00", "09:40"],
  ["09:50", "10:30"],
  ["10:40", "11:20"],
  ["11:30", "12:10"],
];

export const FIRST_NAMES = [
  "Ahmet", "Ali", "Mehmet", "Yusuf", "Mustafa", "Ömer", "Emre", "Hasan", "Burak", "Hüseyin", "Can", "İbrahim", "Kerem", "Bilal", "Arda",
  "Hamza", "Mert", "Furkan", "Ozan", "Enes", "Yasin", "Berat", "Talha", "Eren", "Efe", "Abdullah", "Kaan", "Selim", "Alp", "Murat", "Taha",
  "Halil", "Salih", "Yiğit", "Zeki", "Musa", "Harun", "Bekir", "Cemil", "Davut",
];
export const LAST_NAMES = [
  "Yılmaz", "Kaya", "Demir", "Çelik", "Şahin", "Yıldız", "Öztürk", "Aydın", "Özdemir", "Arslan", "Doğan", "Kılıç", "Aslan", "Çetin",
  "Kara", "Koç", "Kurt", "Özkan", "Şimşek", "Polat", "Güneş", "Çakır", "Acar", "Bulut", "Keskin", "Ünal", "Tunç", "Güler",
];
export const PARENT_FIRST_NAMES = ["Ali", "Hüseyin", "İbrahim", "Fikret", "Haydar", "Erdal", "Osman", "Ramazan", "Hakan", "Sezgin", "Yavuz", "Recep"];

/** Yıllık plan metinleri (plan.ts > parsePlan biçimi: "# Ünite", "Konu | hafta"). Temsilîdir. */
export const PLAN_SOURCES: Record<string, string> = {
  Matematik: [
    "# Sayılar ve Cebir",
    "Kümeler | 2",
    "Denklemler ve Eşitsizlikler | 3",
    "Üslü ve Köklü İfadeler | 2",
    "# Fonksiyonlar",
    "Fonksiyon Kavramı | 2",
    "Fonksiyonların Grafikleri | 2",
    "# Geometri",
    "Üçgenler | 3",
    "Dörtgenler | 2",
    "# Veri ve Olasılık",
    "Veri Analizi | 2",
    "Olasılık | 2",
  ].join("\n"),
  "Kur'an-ı Kerim": [
    "# Yüzünden okuma",
    "Mahreç çalışması | 2",
    "Uzatma (med) kuralları | 2",
    "Vakıf ve ibtida | 2",
    "# Ezber",
    "Fatiha ve Bakara 1-5 | 2",
    "Âyetü'l-Kürsî | 2",
    "Amenerrasulü | 2",
    "Duha ve İnşirah | 2",
    "# Tekrar",
    "Genel tekrar ve değerlendirme | 2",
  ].join("\n"),
};

/** Ödevler: ders → başlık havuzu (sırayla kullanılır). */
export const HOMEWORK_TITLES: Record<string, string[]> = {
  Matematik: ["Denklemler testi (20 soru)", "Fonksiyonlar çalışma kâğıdı", "Üslü ifadeler alıştırmaları", "Kümeler konu tekrarı"],
  "Türk Dili ve Edebiyatı": ["Hikâye özeti", "Şiir incelemesi", "Paragraf soruları (30 soru)", "Kitap okuma: 50 sayfa"],
  İngilizce: ["Unit 3 kelime listesi", "Reading: My Daily Routine", "Present Perfect alıştırmaları", "Kısa paragraf yazma"],
  "Kur'an-ı Kerim": ["Ezber: Âyetü'l-Kürsî", "Mahreç tekrarı", "Ezber: Duha suresi", "Yüzünden okuma: 2 sayfa"],
};

/** Deneme sınavları: türü ve bugünden kaç gün önce yapıldığı. 11 ve 12. sınıflar girer. */
export const EXAMS: { name: string; type: string; daysAgo: number }[] = [
  { name: "TYT Deneme 1", type: "TYT", daysAgo: 38 },
  { name: "TYT Deneme 2", type: "TYT", daysAgo: 24 },
  { name: "TYT Deneme 3", type: "TYT", daysAgo: 10 },
];
export const EXAM_CLASSES = ["11-A", "12-A"];

/** Örnek veri kaç gün geriden başlar (yoklama ve ödevler). */
export const HISTORY_DAYS = 28;
