/**
 * AÖL öğrenci sistemi sayfalarını okuyan saf fonksiyonlar (ağ yok). Sayfa yapısı aolweb.meb.gov.tr'nin ASP.NET
 * WebForms sayfalarına aittir; alan ve tablo kimlikleri sitenin kendisinden gelir, değiştirilemez.
 */
import { parse as parseHtml } from "node-html-parser";

/** Dönem Dersleri tablosunun (grdAktifDonem) bir satırı. Boş hücre null; sayısal alanlar sayı (45,5 → 45.5). */
export type AolCourse = {
  code: string;
  name: string;
  category: string | null;
  credit: number | null;
  session: number | null;
  score: number | null;
  grade: number | null;
  coursePeriod: number | null;
  examStatus: string | null;
};

/** Sütun başlığı → alan. Sitedeki başlıklar büyük harfle ve Türkçe karakterle yazılır. */
const COLUMNS: Record<string, keyof AolCourse> = {
  "DERS KODU": "code",
  "DERS ADI": "name",
  "KATEGORİ": "category",
  "KREDİ": "credit",
  "OTURUM": "session",
  "PUANI": "score",
  "NOTU": "grade",
  "DÖNEM": "coursePeriod",
  "SINAV DURUMU": "examStatus",
};
const NUMERIC = new Set<keyof AolCourse>(["credit", "session", "score", "grade", "coursePeriod"]);

export class AolLayoutError extends Error {}

const text = (value: string) => value.replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();

/** Formun gizli alanları (__VIEWSTATE, __EVENTVALIDATION vb.): bir sonraki POST'ta aynen geri gönderilir. */
export function hiddenFields(html: string): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const input of parseHtml(html).querySelectorAll("input[type=hidden]")) {
    const name = input.getAttribute("name");
    if (name) fields[name] = input.getAttribute("value") ?? "";
  }
  return fields;
}

/** Sayfadaki `alert('…')` iletileri (giriş hataları böyle bildirilir). */
export function alertMessages(html: string): string[] {
  return [...html.matchAll(/alert\(\s*'((?:[^'\\]|\\.)*)'\s*\)/g)].map((m) => m[1].replace(/\\(.)/g, "$1"));
}

function numeric(value: string): number | null | string {
  const n = Number(value.replace(",", "."));
  return value !== "" && Number.isFinite(n) ? n : value;
}

/** Dönem Dersleri sayfası (AOL01029.aspx): dönem adı (ör. "2026-1"), öğrenci adı ve dersler. */
export function parseTermCourses(html: string): { term: string; studentName: string; courses: AolCourse[] } {
  const root = parseHtml(html);
  const table = root.querySelector("#grdAktifDonem");
  if (!table) throw new AolLayoutError("Dönem Dersleri tablosu bulunamadı.");
  const rows = table.querySelectorAll("tr").map((tr) => tr.querySelectorAll("th, td").map((cell) => text(cell.text)));
  const header = rows[0] ?? [];
  const fields = header.map((h) => COLUMNS[h.toLocaleUpperCase("tr")]);
  if (!fields.includes("code") || !fields.includes("name")) throw new AolLayoutError("Dönem Dersleri tablosunun sütunları beklenenden farklı.");
  const courses = rows.slice(1)
    .filter((cells) => cells.length === header.length) // "Kayıt bulunamadı" gibi tek hücreli satır
    .map((cells) => {
      const course: AolCourse = { code: "", name: "", category: null, credit: null, session: null, score: null, grade: null, coursePeriod: null, examStatus: null };
      fields.forEach((field, i) => {
        if (!field) return;
        const value = cells[i];
        if (field === "code" || field === "name") course[field] = value;
        else if (NUMERIC.has(field)) {
          const n = numeric(value);
          // Beklenmedik metin (ör. "G") sayısal alana yazılmaz; sınav durumu ayrı sütunda
          (course as Record<string, unknown>)[field] = typeof n === "number" ? n : null;
        } else (course as Record<string, unknown>)[field] = value || null;
      });
      return course;
    })
    .filter((c) => c.code && c.name);
  return {
    term: text(root.querySelector("#lblDonem")?.text ?? ""),
    studentName: text(root.querySelector("#PageHeader1_lblOgrenciAdi")?.text ?? ""),
    courses,
  };
}

/** Not dökümü satırı (Ders Bilgileri (Alınan) > Başarılı / Başarısız Dersler: AOL01003, AOL01004). */
export type AolTranscriptRow = {
  code: string;
  name: string;
  credit: number | null;
  score: number | null;
  grade: number | null;
  /** "GİRDİ", "GİRMEDİ"…; sınavı henüz yapılmamış derste boş */
  examStatus: string | null;
  /** AÖL dönemi, ör. "2025-2" */
  term: string;
  passed: boolean;
};

const TRANSCRIPT_COLUMNS: Record<string, "code" | "name" | "score" | "grade" | "credit" | "examStatus" | "term"> = {
  "DERS KODU": "code",
  "DERS ADI": "name",
  "SINAV PUANI": "score",
  "NOTU": "grade",
  "KREDİ": "credit",
  "SINAV DURUMU": "examStatus",
  "DÖNEM": "term",
};

const tableRows = (table: ReturnType<ReturnType<typeof parseHtml>["querySelector"]>) =>
  (table?.querySelectorAll("tr") ?? []).map((tr) => tr.querySelectorAll("th, td").map((cell) => text(cell.text)));

/** Başarılı (`#grdBasarili`) ya da başarısız (`#grdBasarisiz`) dersler. Tablo yoksa (hiç ders yok) boş liste. */
export function parseTranscript(html: string, passed: boolean): AolTranscriptRow[] {
  const root = parseHtml(html);
  const table = root.querySelector(passed ? "#grdBasarili" : "#grdBasarisiz");
  if (!table) {
    if (/Ba(ş|s)ar(ı|i)l(ı|i) Dersler|Ba(ş|s)ar(ı|i)s(ı|i)z Dersler/i.test(html)) return [];
    throw new AolLayoutError("Not dökümü tablosu bulunamadı.");
  }
  const rows = tableRows(table);
  const header = rows[0] ?? [];
  const fields = header.map((h) => TRANSCRIPT_COLUMNS[h.toLocaleUpperCase("tr")]);
  if (!fields.includes("code") || !fields.includes("term") || !fields.includes("score")) throw new AolLayoutError("Not dökümü tablosunun sütunları beklenenden farklı.");
  return rows.slice(1).filter((cells) => cells.length === header.length).flatMap((cells) => {
    const value = (field: string) => cells[fields.indexOf(field as never)] ?? "";
    const num = (field: string) => { const n = numeric(value(field)); return typeof n === "number" ? n : null; };
    const row: AolTranscriptRow = {
      code: value("code"), name: value("name"), credit: num("credit"), score: num("score"), grade: num("grade"),
      examStatus: value("examStatus") || null, term: value("term"), passed,
    };
    return row.code && row.term ? [row] : [];
  });
}

/** Kredi Bilgileri (AOL01002): kazanılan toplam kredi, mezuniyet için gereken kredi, kalan zorunlu ders sayısı. */
export function parseCredits(html: string): { earned: number; required: number | null; remainingRequiredCourses: number | null } {
  const root = parseHtml(html);
  const read = (id: string) => { const n = numeric(text(root.querySelector(`#${id}`)?.text ?? "")); return typeof n === "number" ? n : null; };
  const earned = read("lblToplamKredi");
  if (earned === null) throw new AolLayoutError("Kredi bilgisi bulunamadı.");
  return { earned, required: read("lblToplamKrediMzn"), remainingRequiredCourses: read("lblZorunluDers") };
}

/** Sınav giriş belgesinin bir oturumu. Kişisel alanlar (baba adı, doğum yeri, adres) okunmaz. */
export type AolExamSession = { session: number; startsAt: string; place: string; district: string; room: string; seat: string; courses: { code: string; name: string }[] };

/**
 * Sınav Giriş Belgesi (AOL01012): oturumlar (`lbl1_1` tarih, `lbl1_2` salon/sıra, `lblOkul` yer, `grdDersler1` dersler;
 * 2. oturumda alanların sonuna 2 eklenir). Belge yayımlanmadıysa boş liste. `startsAt`: Türkiye saatiyle "YYYY-MM-DDTHH:MM".
 */
export function parseExamEntry(html: string): AolExamSession[] {
  const root = parseHtml(html);
  const sessions: AolExamSession[] = [];
  for (let n = 1; n <= 4; n++) {
    const when = /(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/.exec(text(root.querySelector(`#lbl${n}_1`)?.text ?? ""));
    if (!when) continue;
    const suffix = n === 1 ? "" : String(n);
    const seat = text(root.querySelector(`#lbl${n}_2`)?.text ?? "");
    const room = /Salon No:\s*([^-]+?)\s*(?:-|$)/i.exec(seat)?.[1] ?? "";
    const courses = tableRows(root.querySelector(`#grdDersler${n}`)).slice(1)
      .filter((cells) => cells.length >= 2 && cells[0])
      .map(([code, name]) => ({ code, name }));
    sessions.push({
      session: n,
      startsAt: `${when[3]}-${when[2]}-${when[1]}T${when[4]}:${when[5]}`,
      place: text(root.querySelector(`#lblOkul${suffix}`)?.text ?? ""),
      district: text(root.querySelector(`#lblIl_Ilce${suffix}`)?.text ?? ""),
      room,
      seat: /Sıra No:\s*(\S+)/i.exec(seat)?.[1] ?? "",
      courses,
    });
  }
  return sessions;
}

/** AÖL dönem adı "2026-1" → { year: 2026, term: 1 }. Tanınmazsa null. */
export function parseAolTerm(value: string): { year: number; term: number } | null {
  const m = /^(\d{4})\s*[-/]\s*([1-3])$/.exec(value.trim());
  return m ? { year: Number(m[1]), term: Number(m[2]) } : null;
}

// windows-1254 (Türkçe Windows) kod sayfası: site sayfaları ve form gönderimi bu kodlamada
const decoder = new TextDecoder("windows-1254");
const CP1254 = new Map<string, number>();
for (let byte = 0x80; byte <= 0xff; byte++) {
  const char = decoder.decode(Uint8Array.of(byte));
  if (char !== "\ufffd") CP1254.set(char, byte);
}

export function decodeCp1254(bytes: ArrayBuffer | Uint8Array): string {
  return decoder.decode(bytes);
}

/** application/x-www-form-urlencoded, windows-1254 ile (tarayıcının bu sayfadaki davranışı). Kodlanamayan karakter &#NNN; olur. */
export function encodeFormCp1254(fields: Record<string, string>): string {
  const encode = (value: string) => {
    let out = "";
    for (const char of value) {
      if (/[A-Za-z0-9*\-._]/.test(char)) out += char;
      else if (char === " ") out += "+";
      else {
        const code = char.codePointAt(0) ?? 0;
        const byte = code < 0x80 ? code : CP1254.get(char);
        out += byte === undefined ? encode(`&#${code};`) : `%${byte.toString(16).toUpperCase().padStart(2, "0")}`;
      }
    }
    return out;
  };
  return Object.entries(fields).map(([k, v]) => `${encode(k)}=${encode(v)}`).join("&");
}
