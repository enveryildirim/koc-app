/**
 * Tarih yardımcıları (istemci + sunucu güvenli). Bütün takvim günü hesapları buradan yapılır.
 *
 * Takvim günü uygulamada "YYYY-MM-DD" metnidir ve her zaman İstanbul saatine göredir. Yardımcılar sürecin saat
 * dilimine (`TZ`) güvenmez: sunucu, MCP sunucusu, betikler ve tarayıcı aynı günü üretir. `toISOString().slice(0, 10)`
 * UTC günü verdiği için (gece 00:00–03:00 arası dün) lint kuralıyla yasaktır; yerine `ymd()` kullanılır.
 */

/**
 * Uygulamanın saat dilimi. Sunucu instrumentation.ts ile bu dilimde çalışır; tarayıcıda biçimlendirilen
 * anlık zamanlar (createdAt gibi) da bu dilimle gösterilir. Böylece sunucu ve tarayıcı aynı metni üretir.
 */
export const APP_TIME_ZONE = "Europe/Istanbul";
/** İstanbul'un UTC farkı. Türkiye 2016'dan beri yaz saati uygulamıyor; değişirse buradan güncellenir. */
export const APP_UTC_OFFSET = "+03:00";

/** Anlık zamanı (ISO / Date) uygulama saat diliminde "gg.aa.yyyy ss:dd:sn" biçiminde gösterir. */
export function fmtDateTime(d: Date | string, opts: Intl.DateTimeFormatOptions = {}) {
  return new Date(d).toLocaleString("tr-TR", { timeZone: APP_TIME_ZONE, ...opts });
}

const DAY_PARTS = new Intl.DateTimeFormat("en-US", { timeZone: APP_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

/** Anlık zamanın İstanbul'daki takvim günü: YYYY-MM-DD (varsayılan: bugün). */
export function ymd(d: Date | string | number = new Date()) {
  const parts = Object.fromEntries(DAY_PARTS.formatToParts(new Date(d)).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Günün İstanbul'da 00:00'ı (sorgu aralığının başı). */
export const startOfDay = (date: string) => new Date(`${date}T00:00:00${APP_UTC_OFFSET}`);
/** Günün İstanbul'da 23:59:59.999'u (sorgu aralığının sonu). */
export const endOfDay = (date: string) => new Date(`${date}T23:59:59.999${APP_UTC_OFFSET}`);
/** Günün İstanbul'da öğle saati: gün hesabında saat dilimi kaymasından etkilenmeyen tek an. */
export const atNoon = (date: string) => new Date(`${date}T12:00:00${APP_UTC_OFFSET}`);

/** Takvim gününü Türkçe gösterir: `fmtDay("2026-12-01", { day: "numeric", month: "long" })` → "1 Aralık". */
export function fmtDay(date: string, opts: Intl.DateTimeFormatOptions = {}) {
  return atNoon(date).toLocaleDateString("tr-TR", { timeZone: APP_TIME_ZONE, ...opts });
}

/** YYYY-MM-DD için 1 = Pazartesi … 7 = Pazar */
export function dayOfWeek(date: string) {
  return ((atNoon(date).getUTCDay() + 6) % 7) + 1;
}

/** YYYY-MM-DD tarihine gün ekler. */
export function addDays(date: string, n: number) {
  return ymd(atNoon(date).getTime() + n * 86400000);
}

/** Ayın takvim ızgarası: Pazartesi ile başlayan tam haftalar (YYYY-MM-DD dizileri). month = "YYYY-MM" */
export function monthGrid(month: string) {
  const first = `${month}-01`;
  const start = addDays(first, 1 - dayOfWeek(first));
  const weeks: string[][] = [];
  for (let d = start; weeks.length < 6; ) {
    const week = Array.from({ length: 7 }, (_, i) => addDays(d, i));
    if (weeks.length > 0 && !week[0].startsWith(month)) break;
    weeks.push(week);
    d = addDays(d, 7);
  }
  return weeks;
}

export const addMonths = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  const i = y * 12 + (m - 1) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
};

export const monthLabel = (month: string) => fmtDay(`${month}-01`, { month: "long", year: "numeric" });
