/** curriculum — müfredat: ders + düzey için ünite / konu / kazanım listesi (istemci + sunucu güvenli). */
export { SAMPLE_CURRICULUM } from "./sample";

export type CurriculumRow = {
  subject: string;
  grade: string;
  unit: string;
  topic: string;
  code: string;
  outcome: string;
  weeks: number;
};

export const gradeLabel = (g: string) => (/^\d+$/.test(g) ? `${g}. sınıf` : g);

// Ad karşılaştırma ve düzey yazılışı katalogda tanımlı; buradan da kullanılabilsin diye yeniden dışa açılır
import { foldName as topicKey, gradeSortKey, normGrade, subjectKey } from "@/modules/catalog";
export { topicKey, gradeSortKey, normGrade, subjectKey };

/**
 * Soru havuzundaki sınıf / seviye seçenekleri: yalnız kurumun girdikleri (sınıfların düzeyi, müfredat, havuzdaki sorular).
 * Sabit varsayılan liste yoktur; yazılışlar birleşir ("9. sınıf" = "9"), sınıf sırasıyla dizilir.
 */
export function mergeGrades(...lists: string[][]) {
  return [...new Set(lists.flat().map(normGrade).filter(Boolean))].sort((a, b) => gradeSortKey(a).localeCompare(gradeSortKey(b), "tr"));
}

/**
 * Müfredat düzey seçenekleri: yalnız kurumun girdikleri, yani sınıfların düzeyleri (9, 10, Seviye-2…) ve var olan setlerin düzeyleri.
 * Sabit ya da otomatik eklenen düzey yok: hiçbir sınıfa düzey girilmemişse boş döner.
 */
export function curriculumGradeOptions(classLevels: string[], existing: string[] = []) {
  return mergeGrades(classLevels, existing);
}

/**
 * Bir düzeyin takipte hangi sınıflara ve deneme türlerine karşılık geldiği.
 * levels: Classroom.level değerleri; examTypes: Exam.type değerleri; grades: soru havuzundaki düzey değerleri.
 */
export function gradeScope(grade: string) {
  const map: Record<string, { levels: string[]; examTypes: string[]; grades: string[] }> = {
    "8": { levels: ["8"], examTypes: ["LGS"], grades: ["8", "LGS"] },
    LGS: { levels: ["8", "LGS"], examTypes: ["LGS"], grades: ["8", "LGS"] },
    "11": { levels: ["11"], examTypes: ["TYT", "AYT"], grades: ["11"] },
    "12": { levels: ["12"], examTypes: ["TYT", "AYT"], grades: ["12", "TYT", "AYT"] },
    TYT: { levels: ["11", "12", "TYT"], examTypes: ["TYT"], grades: ["TYT", "11", "12"] },
    AYT: { levels: ["11", "12", "AYT"], examTypes: ["AYT"], grades: ["AYT", "11", "12"] },
  };
  return map[grade] ?? { levels: [grade], examTypes: [], grades: [grade] };
}

/**
 * Müfredat satırlarından yıllık plan metni ("Konu | hafta" satırları). Ünite değiştikçe "# Ünite" başlığı yazılır
 * (setin hiç ünitesi yoksa başlık yok). Aynı ünitede art arda aynı konu gelirse haftalar toplanır.
 */
export function planSourceOf(rows: Pick<CurriculumRow, "topic" | "weeks" | "unit">[]) {
  const merged: { topic: string; weeks: number; unit: string }[] = [];
  for (const r of rows) {
    const last = merged[merged.length - 1];
    if (last && last.unit === r.unit && last.topic.toLocaleLowerCase("tr-TR") === r.topic.toLocaleLowerCase("tr-TR")) last.weeks += r.weeks;
    else merged.push({ topic: r.topic, weeks: r.weeks, unit: r.unit });
  }
  const withUnits = merged.some((m) => m.unit);
  const out: string[] = [];
  merged.forEach((m, i) => {
    if (withUnits && (i === 0 || merged[i - 1].unit !== m.unit)) out.push(`# ${m.unit}`);
    out.push(m.weeks > 1 ? `${m.topic} | ${Math.min(20, m.weeks)}` : m.topic);
  });
  return out.join("\n");
}


/** Ders adı listelerini birleştirir: aynı ders bir kez, ilk geçen yazılışla (öncelikli liste önce verilir); Türkçe sıralı. */
export function mergeSubjectNames(...lists: string[][]) {
  const seen = new Map<string, string>();
  for (const l of lists) for (const s of l) if (s.trim() && !seen.has(subjectKey(s))) seen.set(subjectKey(s), s.trim());
  return [...seen.values()].sort((a, b) => a.localeCompare(b, "tr"));
}

/** Müfredat satırının kazanım alanları (soru havuzu gösterir). */
export type OutcomeRow = { id: string; subject: string; grade: string; unit: string; topic: string; code: string; outcome: string };

/** Ders → konu adları, tüm düzeyler birlikte ve müfredat sırasıyla. */
export function topicNamesBySubject(rows: readonly Pick<OutcomeRow, "subject" | "topic">[]) {
  const out: Record<string, string[]> = {};
  for (const { subject, topic } of rows) {
    const list = (out[subject] ??= []);
    if (!list.includes(topic)) list.push(topic);
  }
  return out;
}

/**
 * Sorunun (ders, düzey, konu) adlarına uyan müfredat satırı; yoksa null.
 * Ders ve konu ad olarak karşılaştırılır (büyük/küçük harf, şapka, noktalama önemsiz; ders adında boşluk da). Düzey girilmişse o düzeyin satırı;
 * girilmemişse yalnızca tek düzeyde geçen konu bağlanır (hangi sınıfın kazanımı olduğu belirsiz kalmasın).
 */
export function matchOutcome(rows: OutcomeRow[], q: { subject: string; grade: string; topic: string }): OutcomeRow | null {
  if (!q.topic.trim()) return null;
  const s = subjectKey(q.subject);
  const t = topicKey(q.topic);
  const same = rows.filter((r) => subjectKey(r.subject) === s && topicKey(r.topic) === t);
  if (!same.length) return null;
  const candidates = q.grade ? same.filter((r) => r.grade === normGrade(q.grade)) : same;
  return candidates.length === 1 ? candidates[0] : null;
}

/* ----------------------------- Tablo aktarımı ----------------------------- */

type Field = keyof CurriculumRow;

/** Excel sütunları: başlık, kabul edilen başlık yazımları. Şablon ve dışa aktarma bu sırayı kullanır. */
export const CURRICULUM_COLUMNS: { key: Field; label: string; aliases: string[]; required?: boolean }[] = [
  { key: "subject", label: "Ders", aliases: ["ders", "ders adi", "brans"], required: true },
  { key: "grade", label: "Düzey", aliases: ["sinif", "duzey", "sinif duzeyi", "seviye"], required: true },
  { key: "unit", label: "Ünite", aliases: ["unite", "unite adi", "ogrenme alani", "tema"] },
  { key: "topic", label: "Konu", aliases: ["konu", "konu adi", "alt konu"], required: true },
  { key: "code", label: "Kazanım kodu", aliases: ["kazanim kodu", "kod", "kazanim no"] },
  { key: "outcome", label: "Kazanım", aliases: ["kazanim", "kazanim aciklamasi", "aciklama"] },
  // Tarih değil süre: konunun kaç ders haftası süreceği. Boşsa 1; tarihleri yıllık plan verir.
  { key: "weeks", label: "Süre (hafta)", aliases: ["hafta", "hafta sayisi", "sure", "sure hafta", "sure hafta sayisi"] },
];

const setColumns = CURRICULUM_COLUMNS.filter(({ key }) => key === "subject" || key === "grade");

/** Tek bir müfredat setini satır sırasını koruyarak Markdown tablosuna çevirir. */
export function curriculumMarkdown(rows: readonly CurriculumRow[]) {
  if (!rows.length) return "";
  const { subject, grade } = rows[0];
  const columns = CURRICULUM_COLUMNS.filter(({ key }) => key !== "subject" && key !== "grade");
  const escape = (value: string | number) => String(value)
    .replace(/[\\`*_~\[\]<>|&!#]/g, "\\$&")
    .replace(/\r\n|[\r\n]/g, "<br>");
  const heading = (value: string) => escape(value).replace(/·/g, "&#183;");
  const line = (cells: string[]) => `| ${cells.join(" | ")} |`;

  return [
    `# ${heading(subject)} · ${heading(gradeLabel(grade))}`,
    "",
    line(columns.map(({ label }) => label)),
    line(columns.map(() => "---")),
    ...rows.map((row) => line(columns.map(({ key }) => escape(row[key])))),
  ].join("\n");
}

const normH = (s: string) =>
  s
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

type TableParse = { rows: CurriculumRow[]; errors: string[]; missing: string[] };

/**
 * Excel / CSV tablosunu (ilk satır başlık) müfredat satırlarına çevirir.
 * Hatalı satırlar `errors` ile bildirilir ve sonuca girmez; ders / sınıf boşsa üstteki satırınki kullanılır
 * (Excel'de birleştirilmiş hücreler böyle okunur).
 */
export function parseCurriculumTable(table: unknown[][], { inheritUnit = true, rowLines }: {
  inheritUnit?: boolean;
  rowLines?: number[];
} = {}): TableParse {
  if (table.length < 2) return { rows: [], errors: [], missing: ["başlık satırı ve en az bir konu"] };
  const header = table[0].map((h) => normH(String(h ?? "")));
  const idx = Object.fromEntries(CURRICULUM_COLUMNS.map((c) => [c.key, header.findIndex((h) => h === normH(c.label) || c.aliases.includes(h))])) as Record<Field, number>;
  const missing = CURRICULUM_COLUMNS.filter((c) => c.required && idx[c.key] < 0).map((c) => c.label);
  if (missing.length) return { rows: [], errors: [], missing };

  const rows: CurriculumRow[] = [];
  const errors: string[] = [];
  let prev = { subject: "", grade: "", unit: "" };
  table.slice(1).forEach((r, i) => {
    const get = (k: Field) => (idx[k] >= 0 ? String(r[idx[k]] ?? "").trim() : "");
    if (!r.some((c) => String(c ?? "").trim())) return;
    const subject = get("subject") || prev.subject;
    const grade = normGrade(get("grade") || prev.grade);
    // Ünite boşsa aynı ders + sınıfta üstteki ünite sürer (birleştirilmiş hücre).
    const unit = get("unit") || (inheritUnit && subject === prev.subject && grade === prev.grade ? prev.unit : "");
    const topic = get("topic");
    const weeksRaw = get("weeks").replace(",", ".");
    const weeks = weeksRaw ? Number(weeksRaw) : 1;
    const line = rowLines?.[i] ?? i + 2;
    if (!subject || !grade) return errors.push(`${line}. satır: ders ve sınıf gerekli.`);
    if (!topic) return errors.push(`${line}. satır: konu boş.`);
    if (!Number.isInteger(weeks) || weeks < 1 || weeks > 20) return errors.push(`${line}. satır: süre 1–20 hafta arası tam sayı olmalı.`);
    rows.push({
      subject: subject.slice(0, 60),
      grade: grade.slice(0, 20),
      unit: unit.slice(0, 120),
      topic: topic.slice(0, 120),
      code: get("code").slice(0, 40),
      outcome: get("outcome").slice(0, 400),
      weeks,
    });
    prev = { subject, grade, unit };
  });
  return { rows, errors, missing: [] };
}

function markdownCells(line: string): string[] {
  const cells: string[] = [];
  let cell = "";
  // Bir ters eğik çizgi sonraki karakterle birlikte okunur; kaçışlı | sütun bölmez.
  for (let i = line.startsWith("|") ? 1 : 0; i < line.length; i++) {
    const char = line[i];
    if (char === "|") {
      cells.push(cell);
      cell = "";
    } else if (char === "\\" && i + 1 < line.length) {
      cell += char + line[++i];
    } else {
      cell += char;
    }
  }
  if (cell || !line.endsWith("|")) cells.push(cell);
  return cells.map((value) => value.trim());
}

const unescapeMarkdown = (value: string) => value.replace(
  /\\([\\`*_~\[\]<>|&!#])|<br\s*\/?>|&#183;/gi,
  (token, escaped: string | undefined) => escaped ?? (token.startsWith("<") ? "\n" : "·"),
);

/** Panoya kopyalanan tek setin Markdown başlığını ve tablosunu okur. */
export function parseCurriculumMarkdown(text: string): TableParse {
  const error = (message: string): TableParse => ({ rows: [], errors: [message], missing: [] });
  let lines = text.split(/\r\n|[\r\n]/).map((value, index) => ({ value: value.trim(), line: index + 1 })).filter(({ value }) => value);
  if (/^```(?:markdown|md)?$/i.test(lines[0]?.value ?? "") && lines.at(-1)?.value === "```") lines = lines.slice(1, -1);

  const [title, header, separator, ...body] = lines;
  const heading = title?.value.match(/^#{1,6}\s+(.+)$/)?.[1].split(/\s+·\s+/) ?? [];
  if (heading.length !== 2 || heading.some((part) => !part.trim())) {
    return error('Ders ve seviye başlığı gerekli. Örnek başlık “# Matematik · 8. sınıf”.');
  }
  if (!header || !separator || !body.length) return error("Markdown tablosunda sütun başlıkları ve en az bir konu olmalı.");

  const columns = markdownCells(header.value).map(unescapeMarkdown);
  const markers = markdownCells(separator.value);
  if (columns.length !== markers.length || !markers.every((cell) => /^:?-{3,}:?$/.test(cell))) {
    return error(`${separator.line}. satır: Sütun başlıklarının altında Markdown tablo ayıracı olmalı.`);
  }
  // Setin ders ve düzeyi başlıktan gelir; tabloda tekrar verilen alanlar çakışabilir.
  const setHeaders = setColumns.flatMap(({ label, aliases }) => [normH(label), ...aliases]);
  if (columns.some((label) => setHeaders.includes(normH(label)))) {
    return error(`${header.line}. satır: Ders ve düzeyi tablonun üstündeki başlığa yazın.`);
  }

  const [subject, grade] = heading.map(unescapeMarkdown);
  const table = [[...setColumns.map(({ label }) => label), ...columns]];
  const rowLines: number[] = [];
  const errors: string[] = [];
  for (const { value, line } of body) {
    const cells = markdownCells(value);
    if (cells.length !== columns.length) {
      errors.push(`${line}. satır: ${columns.length} sütun olmalı.`);
    } else {
      table.push([subject, grade, ...cells.map(unescapeMarkdown)]);
      rowLines.push(line);
    }
  }
  if (errors.length) return { rows: [], errors, missing: [] };
  return parseCurriculumTable(table, { inheritUnit: false, rowLines });
}

/** Konu önerilerini birleştirir: önce müfredat sırası, ardından müfredatta olmayan mevcut adlar. */
export function mergeTopicSuggestions(curriculum: Record<string, string[]>, existing: Record<string, string[]>) {
  const out: Record<string, string[]> = {};
  for (const [s, list] of [...Object.entries(curriculum), ...Object.entries(existing)]) {
    const cur = (out[s] ??= []);
    for (const t of list) if (!cur.some((x) => x.toLocaleLowerCase("tr-TR") === t.toLocaleLowerCase("tr-TR"))) cur.push(t);
  }
  return out;
}
