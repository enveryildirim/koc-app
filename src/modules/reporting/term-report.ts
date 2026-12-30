/**
 * Dönem / devre karnesi ve seviye geçiş önerisi: saf kurallar (istemci ve sunucu için güvenli).
 * Değerlendirme formu kriterleri, ek bilgi alanları, karne tasarımı (Seçenek 1), dönemlik içerik seçimi
 * ve kurum ortalaması / deneme başarı % hesapları burada tanımlanır.
 */

/** Adab / davranış dereceleri: dört basamak (anahtarlar veritabanı ile uyumlu). */
export const CONDUCT = { VERY_GOOD: "Çok iyi", GOOD: "İyi", FAIR: "Orta", POOR: "Geliştirilmeli" } as const;
export type Conduct = keyof typeof CONDUCT;
export const CONDUCT_KEYS = Object.keys(CONDUCT) as Conduct[];

/** Değerlendirme formu için varsayılan 4 basamak etiketleri (birim isterse değiştirebilir). */
export const DEFAULT_RATING_SCALE: Record<Conduct, string> = {
  VERY_GOOD: "Pekiyi",
  GOOD: "İyi",
  FAIR: "Orta",
  POOR: "Geliştirmeli",
};

/** Derecelerin ekran ve baskı renkleri (açık zemin, yüksek kontrastlı metin). */
export const RATING_TONES: Record<Conduct, { cls: string; bg: string; fg: string; border: string }> = {
  VERY_GOOD: { cls: "bg-emerald-50 text-emerald-800 ring-emerald-200", bg: "#ecfdf5", fg: "#065f46", border: "#a7f3d0" },
  GOOD: { cls: "bg-sky-50 text-sky-800 ring-sky-200", bg: "#f0f9ff", fg: "#075985", border: "#bae6fd" },
  FAIR: { cls: "bg-amber-50 text-amber-800 ring-amber-200", bg: "#fffbeb", fg: "#92400e", border: "#fde68a" },
  POOR: { cls: "bg-orange-50 text-orange-800 ring-orange-200", bg: "#fff7ed", fg: "#9a3412", border: "#fed7aa" },
};

export const isConduct = (v: unknown): v is Conduct => typeof v === "string" && (CONDUCT_KEYS as readonly string[]).includes(v);

/** Puanların ortalaması (0–100, bir ondalık); gelmediği ya da puanı olmayan kayıt sayılmaz. Kayıt yoksa null. */
export function percentAverage(list: { percent: number | null; absent?: boolean }[]) {
  const values = list.filter((s) => !s.absent && s.percent !== null).map((s) => s.percent as number);
  return values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null;
}

/** Ortak deneme başarı yüzdesi (net / soru sayısı * 100, tam sayı). */
export function examSuccessPercent(net: number, maxNet: number): number | null {
  if (!Number.isFinite(net) || !Number.isFinite(maxNet) || maxNet <= 0) return null;
  return Math.round((net / maxNet) * 100);
}

/**
 * Yazılı / uygulama kayıtlarından başlık bazlı birim ortalaması ve genel birim ortalaması.
 * Gelmeyen (absent) ve puanı olmayan kayıtlar ortalamaya girmez.
 */
export function groupInstitutionAverages(rows: { title: string; percent: number | null; absent: boolean }[]) {
  const buckets = new Map<string, { percent: number | null; absent: boolean }[]>();
  for (const r of rows) {
    const key = r.title.trim();
    if (!key) continue;
    const list = buckets.get(key);
    if (list) list.push(r);
    else buckets.set(key, [r]);
  }
  const byTitle: Record<string, number | null> = {};
  const averages: number[] = [];
  for (const [title, list] of buckets) {
    const avg = percentAverage(list);
    byTitle[title] = avg;
    if (avg !== null) averages.push(avg);
  }
  const overall = averages.length ? Math.round((averages.reduce((a, b) => a + b, 0) / averages.length) * 10) / 10 : null;
  return { byTitle, overall };
}

/**
 * Ezber özeti: dönemde teslimi olan parçalar. Oran, teslim günü geçmiş ve işaretlenmiş (verdi / eksik / veremedi)
 * parçalarda "verdi"nin payıdır; dinlenmemiş ve teslimi gelmemiş parça orana girmez (ödev oranındaki "Bekliyor" gibi).
 * Geciken: teslimi geçmiş, eksik ya da veremedi.
 */
export function memorizationSummary(parts: { status: string; due: string }[], today: string) {
  const due = parts.filter((p) => p.due < today && p.status !== "PENDING");
  const count = (status: string) => parts.filter((p) => p.status === status).length;
  return {
    total: parts.length,
    done: count("DONE"),
    partial: count("PARTIAL"),
    notDone: count("NOT_DONE"),
    debts: due.filter((p) => p.status === "PARTIAL" || p.status === "NOT_DONE").length,
    rate: due.length ? Math.round((due.filter((p) => p.status === "DONE").length / due.length) * 100) : null,
  };
}

export type PromotionThresholds = { minAttendance: number; minOral: number; minMemorization: number };
/** Varsayılan eşikler: devam %80, şifâhî ortalaması 60, ezber %70. Birim ayarıdır. */
export const PROMOTION_DEFAULTS: PromotionThresholds = { minAttendance: 80, minOral: 60, minMemorization: 70 };

export function normalizePromotion(raw: unknown): PromotionThresholds {
  if (!raw || typeof raw !== "object") return PROMOTION_DEFAULTS;
  const r = raw as Record<string, unknown>;
  const ok = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 100;
  return ok(r.minAttendance) && ok(r.minOral) && ok(r.minMemorization)
    ? { minAttendance: r.minAttendance, minOral: r.minOral, minMemorization: r.minMemorization }
    : PROMOTION_DEFAULTS;
}

export type PromotionMetrics = { attendance: number | null; oral: number | null; memorization: number | null };

/**
 * Geçiş önerisi: verisi olan her ölçüt eşikle karşılaştırılır; biri altındaysa "REPEAT" ve nedenleri, hepsi tutuyorsa
 * "PASS". Hiç veri yoksa öneri yapılmaz ("").
 */
export function promotionSuggestion(m: PromotionMetrics, t: PromotionThresholds) {
  const reasons: string[] = [];
  if (m.attendance !== null && m.attendance < t.minAttendance) reasons.push(`Devam %${m.attendance} (en az %${t.minAttendance})`);
  if (m.oral !== null && m.oral < t.minOral) reasons.push(`Şifâhî ${m.oral} (en az ${t.minOral})`);
  if (m.memorization !== null && m.memorization < t.minMemorization) reasons.push(`Ezber %${m.memorization} (en az %${t.minMemorization})`);
  const any = m.attendance !== null || m.oral !== null || m.memorization !== null;
  return { suggestion: (!any ? "" : reasons.length ? "REPEAT" : "PASS") as "" | "PASS" | "REPEAT", reasons };
}

/* ==================== Değerlendirme Formu (Kanaat Kriterleri + Ek Alanlar) ==================== */

export type EvaluationCriterion = { id: string; label: string };
export type ExtraField = { id: string; label: string; scope: "student" | "class" };

export type EvaluationFormConfig = {
  criteria: EvaluationCriterion[];
  scale: Record<Conduct, string>;
  extraFields: ExtraField[];
};

export const EVALUATION_LIMITS = { maxCriteria: 15, maxExtraFields: 6, maxLabel: 80, maxScaleLabel: 24, maxComment: 3000 } as const;

export const DEFAULT_EVALUATION_FORM: EvaluationFormConfig = {
  criteria: [],
  scale: { ...DEFAULT_RATING_SCALE },
  extraFields: [],
};

export const EVALUATION_PRESETS: Record<"etut" | "dahili" | "okul", { label: string; description: string; config: EvaluationFormConfig }> = {
  etut: {
    label: "Etüt / Genel",
    description: "8 maddelik yurt ve etüt davranış formu + Kulübü alanı",
    config: {
      criteria: [
        { id: "etut_vakit", label: "Etüt Saatlerine Riayeti" },
        { id: "etut_perf", label: "Etüt İçi Performansı" },
        { id: "program_riayet", label: "Programlara Riayeti" },
        { id: "kilik_kiyafet", label: "Kılık Kıyafet Durumu" },
        { id: "sac_sakal", label: "Saç-Sakal Durumu" },
        { id: "arkadas_uyum", label: "Arkadaşları ile Uyumu" },
        { id: "hoca_hurmet", label: "Hocalarına Karşı Hürmeti" },
        { id: "genel_deg", label: "Genel Değerlendirme" },
      ],
      scale: { ...DEFAULT_RATING_SCALE },
      extraFields: [{ id: "kulup", label: "Kulübü", scope: "student" }],
    },
  },
  dahili: {
    label: "Dahili Ders",
    description: "6 maddelik adab ve derse riayet formu + Okuduğum Kitap alanı",
    config: {
      criteria: [
        { id: "dahili_vakit", label: "Dahili Ders Vaktine Riayeti" },
        { id: "dahili_perf", label: "Dahili Ders Performansı" },
        { id: "program_riayet", label: "Programlara Riayeti" },
        { id: "arkadas_uyum", label: "Arkadaşları ile Uyumu" },
        { id: "hoca_hurmet", label: "Hocalarına Karşı Hürmeti" },
        { id: "genel_deg", label: "Genel Değerlendirme" },
      ],
      scale: { ...DEFAULT_RATING_SCALE },
      extraFields: [{ id: "okudugum_kitap", label: "Okuduğum Kitap", scope: "class" }],
    },
  },
  okul: {
    label: "Okul Takibi",
    description: "6 maddelik akademik alışkanlık ve uyum formu",
    config: {
      criteria: [
        { id: "ders_katilim", label: "Derse Katılım" },
        { id: "odev_sorumluluk", label: "Ödev Sorumluluğu" },
        { id: "calisma_duzeni", label: "Ders Çalışma Düzeni" },
        { id: "arkadas_uyum", label: "Arkadaşları ile Uyumu" },
        { id: "ogretmen_saygi", label: "Öğretmenlerine Saygısı" },
        { id: "genel_deg", label: "Genel Değerlendirme" },
      ],
      scale: { ...DEFAULT_RATING_SCALE },
      extraFields: [],
    },
  },
};

const safeId = (raw: unknown): string | null => {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  return /^[A-Za-z0-9_-]{1,48}$/.test(s) ? s : null;
};

const cleanText = (raw: unknown, max: number): string => (typeof raw === "string" ? raw.trim().slice(0, max) : "");

/** Bozuk veya eksik değerlendirme formu JSON'unu güvenle normalleştirir; fırlatmaz. */
export function normalizeEvaluationForm(raw: unknown): EvaluationFormConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...DEFAULT_EVALUATION_FORM, scale: { ...DEFAULT_RATING_SCALE }, criteria: [], extraFields: [] };
  const r = raw as Record<string, unknown>;
  const seenC = new Set<string>();
  const criteria: EvaluationCriterion[] = [];
  if (Array.isArray(r.criteria)) {
    for (const item of r.criteria) {
      if (!item || typeof item !== "object") continue;
      const o = item as Record<string, unknown>;
      const id = safeId(o.id);
      const label = cleanText(o.label, EVALUATION_LIMITS.maxLabel);
      if (!id || !label || seenC.has(id)) continue;
      seenC.add(id);
      criteria.push({ id, label });
      if (criteria.length >= EVALUATION_LIMITS.maxCriteria) break;
    }
  }
  const scale: Record<Conduct, string> = { ...DEFAULT_RATING_SCALE };
  if (r.scale && typeof r.scale === "object" && !Array.isArray(r.scale)) {
    const s = r.scale as Record<string, unknown>;
    for (const k of CONDUCT_KEYS) {
      const val = cleanText(s[k], EVALUATION_LIMITS.maxScaleLabel);
      if (val) scale[k] = val;
    }
  }
  const seenE = new Set<string>();
  const extraFields: ExtraField[] = [];
  if (Array.isArray(r.extraFields)) {
    for (const item of r.extraFields) {
      if (!item || typeof item !== "object") continue;
      const o = item as Record<string, unknown>;
      const id = safeId(o.id);
      const label = cleanText(o.label, EVALUATION_LIMITS.maxLabel);
      const scope = o.scope === "class" ? "class" : "student";
      if (!id || !label || seenE.has(id)) continue;
      seenE.add(id);
      extraFields.push({ id, label, scope });
      if (extraFields.length >= EVALUATION_LIMITS.maxExtraFields) break;
    }
  }
  return { criteria, scale, extraFields };
}

/** Derece JSON'unu güvenle okur; geçersiz anahtar/değerleri atar. */
export function parseRatings(json: string | null | undefined): Record<string, Conduct> {
  if (!json) return {};
  try {
    const raw = JSON.parse(json);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out: Record<string, Conduct> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (safeId(k) && isConduct(v)) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

/** Ek alan JSON'unu güvenle okur. */
export function parseExtras(json: string | null | undefined): Record<string, string> {
  if (!json) return {};
  try {
    const raw = JSON.parse(json);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (safeId(k) && typeof v === "string") {
        const t = v.trim();
        if (t) out[k] = t.slice(0, 500);
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** Kısa Türkçe güvenli slug (yeni kriter/ek alan/özel görüş kimliği için). */
export function slugKey(text: string): string {
  const map: Record<string, string> = { ç: "c", ğ: "g", ı: "i", İ: "i", ö: "o", ş: "s", ü: "u", Ç: "c", Ğ: "g", Ö: "o", Ş: "s", Ü: "u" };
  const ascii = text.replace(/[çğıİöşüÇĞÖŞÜ]/g, (ch) => map[ch] ?? ch).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32);
  return ascii || "alan";
}

/* ==================== Karne Tasarımı (Seçenek 1) ==================== */

export const REPORT_THEMES = ["modern", "classic", "minimal"] as const;
export type ReportTheme = (typeof REPORT_THEMES)[number];

export const REPORT_THEME_META: Record<ReportTheme, { label: string; description: string }> = {
  modern: { label: "Modern / Kompakt", description: "Renkli üst şerit, kutu özetler, dengeli A4 düzeni" },
  classic: { label: "Resmî / Klasik", description: "Çerçeveli başlık, sade çizgiler, resmî karne duruşu" },
  minimal: { label: "Sade / Baskı Dostu", description: "Az mürekkep, siyah-beyaz yazıcıda da net çıktı" },
};

export const REPORT_ACCENTS = {
  navy: { label: "Lacivert", main: "#1e3a5f", soft: "#eef3f8", border: "#c3d1e2", text: "#142740" },
  emerald: { label: "Zümrüt", main: "#0f6b51", soft: "#ecf7f3", border: "#b8dfd2", text: "#094836" },
  burgundy: { label: "Bordo", main: "#7a2335", soft: "#f9eef0", border: "#e2c1c8", text: "#541623" },
  teal: { label: "Petrol", main: "#115e6d", soft: "#edf6f8", border: "#b9d7de", text: "#0b3f4a" },
  slate: { label: "Antrasit", main: "#334155", soft: "#f1f5f9", border: "#cbd5e1", text: "#1e293b" },
  ink: { label: "Mürekkep", main: "#a03d62", soft: "#f8edf1", border: "#e3c0cd", text: "#702642" },
} as const;
export type ReportAccent = keyof typeof REPORT_ACCENTS;
export const REPORT_ACCENT_KEYS = Object.keys(REPORT_ACCENTS) as ReportAccent[];

export const REPORT_BLOCKS = [
  "summary", "exams", "aol", "written", "oral", "school", "attendance", "homework", "memorization", "evaluation", "comments", "signatures",
] as const;
export type ReportBlockKey = (typeof REPORT_BLOCKS)[number];

export const REPORT_BLOCK_LABELS: Record<ReportBlockKey, string> = {
  summary: "Özet kutuları",
  exams: "Ortak denemeler",
  aol: "AÖL dersleri ve resmî sonuçlar",
  written: "Yazılı / temrin / uygulama notları",
  oral: "Sözlü (şifâhî) değerlendirmeler",
  school: "Okul notları ve devamsızlığı",
  attendance: "Devam özeti",
  homework: "Ödev özeti",
  memorization: "Ezber çizelgesi özeti",
  evaluation: "Genel değerlendirme formu",
  comments: "Hoca ve mesul görüşleri",
  signatures: "İmza satırları",
};

export type ReportCardDesign = {
  logoKey: string;
  theme: ReportTheme;
  accent: ReportAccent;
  title: string;
  subtitle: string;
  intro: string;
  blocks: ReportBlockKey[];
  writtenMode: "individual" | "course";
  showInstitutionAvg: boolean;
  signatures: string[];
};

export const DEFAULT_REPORT_SIGNATURES = ["Etüt Mesulü", "Birim Müdürü", "Veli"];

export const DEFAULT_REPORT_DESIGN: ReportCardDesign = {
  logoKey: "",
  theme: "modern",
  accent: "navy",
  title: "",
  subtitle: "",
  intro: "",
  blocks: [...REPORT_BLOCKS],
  writtenMode: "individual",
  showInstitutionAvg: true,
  signatures: [...DEFAULT_REPORT_SIGNATURES],
};

const SAFE_LOGO_KEY = /^[a-z0-9-]{36}\.(png|jpg|webp)$/;

/** Bozuk veya eksik tasarım JSON'unu güvenle normalleştirir; fırlatmaz. */
export function normalizeReportDesign(raw: unknown): ReportCardDesign {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_REPORT_DESIGN, blocks: [...REPORT_BLOCKS], signatures: [...DEFAULT_REPORT_SIGNATURES] };
  }
  const r = raw as Record<string, unknown>;
  const logoKey = typeof r.logoKey === "string" && SAFE_LOGO_KEY.test(r.logoKey) ? r.logoKey : "";
  const theme: ReportTheme = typeof r.theme === "string" && (REPORT_THEMES as readonly string[]).includes(r.theme)
    ? (r.theme as ReportTheme) : "modern";
  const accent: ReportAccent = typeof r.accent === "string" && r.accent in REPORT_ACCENTS
    ? (r.accent as ReportAccent) : "navy";
  const title = cleanText(r.title, 100);
  const subtitle = cleanText(r.subtitle, 120);
  const intro = cleanText(r.intro, 300);
  let blocks: ReportBlockKey[] = [...REPORT_BLOCKS];
  if (Array.isArray(r.blocks)) {
    const seen = new Set<ReportBlockKey>();
    const filtered: ReportBlockKey[] = [];
    for (const b of r.blocks) {
      if (typeof b === "string" && (REPORT_BLOCKS as readonly string[]).includes(b) && !seen.has(b as ReportBlockKey)) {
        seen.add(b as ReportBlockKey);
        filtered.push(b as ReportBlockKey);
      }
    }
    blocks = filtered;
  }
  const writtenMode = r.writtenMode === "course" ? "course" : "individual";
  const showInstitutionAvg = typeof r.showInstitutionAvg === "boolean" ? r.showInstitutionAvg : true;
  let signatures = [...DEFAULT_REPORT_SIGNATURES];
  if (Array.isArray(r.signatures)) {
    const cleaned = r.signatures.map((s) => cleanText(s, 40)).filter(Boolean).slice(0, 4);
    if (cleaned.length > 0) signatures = cleaned;
  }
  return { logoKey, theme, accent, title, subtitle, intro, blocks, writtenMode, showInstitutionAvg, signatures };
}

/* ==================== Dönemlik İçerik Seçimi ==================== */

export type TermReportSelection = {
  /** null = dönemdeki tüm ortak denemeler; dizi = yalnız seçilenler */
  examIds: string[] | null;
  /** null = dönemdeki tüm yazılı/uygulama başlıkları; dizi = yalnız seçilenler */
  assessmentTitles: string[] | null;
  /** null = tüm dolu görüşler; dizi = yalnız seçilen kaynaklar */
  commentKeys: string[] | null;
  /** sınıf/grup bazlı ek alan metinleri: { [classroomId]: { [fieldId]: string } } */
  classExtras: Record<string, Record<string, string>>;
};

export const DEFAULT_TERM_SELECTION: TermReportSelection = {
  examIds: null,
  assessmentTitles: null,
  commentKeys: null,
  classExtras: {},
};

const stringListOrNull = (raw: unknown, max: number): string[] | null => {
  if (raw === null || raw === undefined) return null;
  if (!Array.isArray(raw)) return null;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const x of raw) {
    if (typeof x !== "string") continue;
    const t = x.trim();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t.slice(0, 120));
    if (out.length >= max) break;
  }
  return out;
};

/** Bozuk veya eksik dönem seçim JSON'unu güvenle normalleştirir; fırlatmaz. */
export function normalizeTermSelection(raw: unknown): TermReportSelection {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { examIds: null, assessmentTitles: null, commentKeys: null, classExtras: {} };
  }
  const r = raw as Record<string, unknown>;
  const classExtras: Record<string, Record<string, string>> = {};
  if (r.classExtras && typeof r.classExtras === "object" && !Array.isArray(r.classExtras)) {
    for (const [cid, fields] of Object.entries(r.classExtras)) {
      if (!safeId(cid) || !fields || typeof fields !== "object" || Array.isArray(fields)) continue;
      const inner: Record<string, string> = {};
      for (const [fid, val] of Object.entries(fields as Record<string, unknown>)) {
        if (!safeId(fid) || typeof val !== "string") continue;
        const t = val.trim().slice(0, 500);
        if (t) inner[fid] = t;
      }
      if (Object.keys(inner).length > 0) classExtras[cid] = inner;
    }
  }
  return {
    examIds: stringListOrNull(r.examIds, 100),
    assessmentTitles: stringListOrNull(r.assessmentTitles, 100),
    commentKeys: stringListOrNull(r.commentKeys, 50),
    classExtras,
  };
}
