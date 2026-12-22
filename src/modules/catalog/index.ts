/**
 * catalog — ders kataloğu ve düzey listesi (istemci + sunucu güvenli kısım).
 * Ad karşılaştırma anahtarları ve kod önerisi burada; diğer modüller ders / düzey adını buradaki anahtarlarla eşler.
 */

import { ALIASES } from "@/shared/subjects";

export type CatalogSubject = { id: string; code: string; name: string; kind: string };
export type CatalogLevel = { id: string; code: string; name: string; order: number };

/**
 * Katalogda adı değişen ders ya da düzey. Ad sütunu taşıyan her modül bunu alıp kendi tablosundaki adı eşitler
 * (`syncCourseNames`, `syncQuestionNames`…; hepsini api/kurum/katalog çağırır).
 */
export type CatalogRename = { subject?: { id: string; name: string }; level?: { id: string; name: string } };

/** Ders türleri (schedule > COURSE_KINDS ile aynı anahtarlar; etiketleri orada). */
export const SUBJECT_KINDS = ["SCHOOL", "VOCATIONAL", "RELIGIOUS", "PREP", "STUDY"];

/**
 * Ad katlama: büyük-küçük harf, şapka, noktalama ve ı/i farkı gözetilmez ("Kâfiye" = "kafiye", "Mantık" = "Mantik" = "MANTIK").
 * Boşluklar tek boşluk olarak kalır. Ders / düzey anahtarı buradan türer: değişirse kayıtlı anahtarlar açılışta yeniden hesaplanır
 * (prisma/catalog-backfill.ts > rekeyCatalog).
 */
export const foldName = (s: string) =>
  s
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/**
 * Ders adı karşılaştırma anahtarı: büyük/küçük harf, şapka, kesme işareti ve boşluk önemsiz.
 * Dersler'deki "Kur'ân-ı Kerîm" ile müfredattaki "Kuranı Kerim" aynı ders sayılır; eş adlar da ("T.C. İnkılap Tarihi" =
 * "İnkılap Tarihi", "Temel Matematik" = "Matematik"; liste: shared/subjects > ALIASES).
 */
export const subjectKey = (s: string) => {
  const n = String(s ?? "").toLocaleLowerCase("tr-TR").replace(/\s+/g, " ").trim();
  return foldName(ALIASES[n] ?? n).replace(/\s+/g, "");
};

/**
 * Aynı ders mi: yazılış farkı ve eş adlar önemsiz, parça eşleşmesi yok ("Tarih" ≠ "İslam Tarihi"). Kimliği olmayan adlar
 * (deneme bölümü, istemcideki ders listesi) içindir; iki tarafta da katalog kimliği varsa kimlik karşılaştırılır.
 */
export const sameSubject = (a: string | null | undefined, b: string | null | undefined) => {
  const k = subjectKey(a ?? "");
  return !!k && k === subjectKey(b ?? "");
};

const EXAM_GRADES = ["LGS", "TYT", "AYT"];

/** Düzey yazılışını birleştirir: "9. sınıf" = "9", "tyt" = "TYT"; diğerleri olduğu gibi (kırpılmış). */
export function normGrade(v: string) {
  const s = String(v ?? "").trim();
  // İsteğe bağlı nokta boşlukla birlikte tek parça: iki bitişik \s* çok uzun boşlukta karesel zaman alırdı
  const num = s.match(/^(\d{1,2})\s*(?:\.\s*)?(sınıf|sinif)?$/i);
  if (num) return String(Number(num[1]));
  const up = s.toLocaleUpperCase("tr-TR");
  return EXAM_GRADES.includes(up) ? up : s;
}

/** Düzey adı karşılaştırma anahtarı: "Seviye-2" = "SEVİYE 2" = "seviye2"; "9. sınıf" = "9". */
export const levelKey = (s: string) => subjectKey(normGrade(s));

/** Sıralama: sayısal sınıflar, sonra sınav düzeyleri, sonra kuruma özgü düzeyler (Seviye-2…). */
export const gradeSortKey = (g: string) => (/^\d+$/.test(g) ? g.padStart(2, "0") : EXAM_GRADES.includes(g) ? `y${EXAM_GRADES.indexOf(g)}` : `z${g}`);

/** ASCII büyük harf (kod için): "Kudûrî Şerif" → "KUDURI SERIF". */
const ascii = (s: string) => foldName(s).replace(/ı/g, "i").toUpperCase();

const STOP = new Set(["VE", "I", "U", "L", "Z", "EL", "UL"]);

/** Kodun uzunluğu sınırı (kullanıcı yazarsa da geçerli). */
export const CODE_MAX = 12;

/** Kullanıcının yazdığı kodu biçimler: ASCII büyük harf ve rakam, boşluk / işaret yok. Boş dönerse kod geçersizdir. */
export const cleanCode = (s: string) => ascii(String(s ?? "")).replace(/[^A-Z0-9]/g, "").slice(0, CODE_MAX);

/** Benzersiz yap: alınmışsa sonuna 2, 3… eklenir. */
function unique(base: string, taken: Set<string>) {
  let code = base;
  for (let i = 2; taken.has(code); i++) code = `${base}${i}`;
  taken.add(code);
  return code;
}

/**
 * Ders adından kod önerisi: tek kelime → ilk 3 harf (İlmihal → ILM); çok kelime → baş harfler (en çok 4); 3 harften kısa
 * kalırsa ilk kelimeden harf eklenir (Kuranı Kerim → KUK). "ve", "-i", "-ı" gibi ekler sayılmaz. taken: alınmış kodlar (güncellenir).
 */
export function suggestSubjectCode(name: string, taken: Set<string>) {
  const words = ascii(name).split(/\s+/).filter((w) => w && !STOP.has(w));
  if (!words.length) return unique("DRS", taken);
  let base: string;
  if (words.length === 1) base = words[0].slice(0, 3);
  else {
    base = words.map((w) => w[0]).join("").slice(0, 4);
    if (base.length < 3) base = (words[0].slice(0, 3 - base.length + 1) + words.slice(1).map((w) => w[0]).join("")).slice(0, 4);
  }
  return unique(base.replace(/[^A-Z0-9]/g, "") || "DRS", taken);
}

/** Düzey adından kod önerisi: "9" → "9", "TYT" → "TYT", "Seviye-2" → "S2", diğerleri ilk 4 harf. */
export function suggestLevelCode(name: string, taken: Set<string>) {
  const n = normGrade(name);
  const a = ascii(n);
  const wordNum = a.match(/^([A-Z])[A-Z]*\s*(\d+)$/);
  const base = /^\d+$/.test(n) || EXAM_GRADES.includes(n) ? n : wordNum ? `${wordNum[1]}${wordNum[2]}` : a.replace(/[^A-Z0-9]/g, "").slice(0, 4) || "DZY";
  return unique(base, taken);
}

/**
 * Birleşik ders adı ("Maksûd ve Avâmil"): iki parçası da katalogda ayrı ders olarak varsa ilk parçanın anahtarı, yoksa null.
 * Katalog doldurulurken bu adla girilmiş sorular ilk derse taşınır (bir soru tek derse aittir).
 */
export function combinedFirstKey(name: string, keys: Set<string>) {
  const parts = name.split(/\s+ve\s+/i).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const k = parts.map(subjectKey);
  return k.every((x) => keys.has(x)) ? k[0] : null;
}
