/**
 * Birim türleri ve yetenekler (saf veri; istemci ve sunucu için güvenli).
 *
 * Kurum (InstitutionGroup) birimlerin çatısıdır; her birimin (Institution) tek bir türü vardır. Tür, birimin hangi
 * özellikleri (yetenek) varsayılan olarak kullandığını belirler; platform yöneticisi birim başına açıp kapatabilir
 * (`Institution.features`). Modüller tür adına bakmaz, yalnızca yetenek okur (`identity > hasCapability`).
 */

export const INSTITUTION_TYPES = ["MIDDLE_SCHOOL", "HIGH_SCHOOL", "OPEN_HIGH_SCHOOL", "INTERNAL_COURSES"] as const;
export type InstitutionType = (typeof INSTITUTION_TYPES)[number];

export const INSTITUTION_TYPE_LABELS: Record<InstitutionType, string> = {
  MIDDLE_SCHOOL: "Ortaokul",
  HIGH_SCHOOL: "Örgün lise",
  OPEN_HIGH_SCHOOL: "Açık lise",
  INTERNAL_COURSES: "Dahili ders",
};

export function isInstitutionType(value: unknown): value is InstitutionType {
  return typeof value === "string" && (INSTITUTION_TYPES as readonly string[]).includes(value);
}

export const CAPABILITIES = [
  "commonExams", "periodCourses", "schedule", "attendance", "homework", "assessments", "yearPlan", "mentors",
  "externalCourses", "successScore", "parentReports",
  "schoolRecords", "performanceTasks", "writtenItems", "readiness", "credits", "memorization", "levelPromotion",
] as const;
export type Capability = (typeof CAPABILITIES)[number];

export function isCapability(value: unknown): value is Capability {
  return typeof value === "string" && (CAPABILITIES as readonly string[]).includes(value);
}

export const CAPABILITY_LABELS: Record<Capability, { name: string; description: string }> = {
  commonExams: { name: "Ortak denemeler", description: "Ortak deneme, optik form, okuyucu TXT ve deneme analizi" },
  periodCourses: { name: "Dönem dersleri", description: "Dönemlik ders kaydı, kişisel deneme kitapçığı ve dönem denemesi raporları" },
  schedule: { name: "Ders programı", description: "Ders ve etüt programı, öğretmenin Bugün ekranı" },
  attendance: { name: "Yoklama", description: "Birimin kendi derslerinde ve etüdünde yoklama" },
  homework: { name: "Ödevler", description: "Ödev ve ödev raporları" },
  assessments: { name: "Değerlendirme", description: "Sözlü, yazılı, uygulama; puan cetveli" },
  yearPlan: { name: "Yıllık plan", description: "Yıllık ya da haftalık plan, işlenen konu, geride kalan ders" },
  mentors: { name: "Etüt mesulü", description: "Etüt mesulü rolü ve sınıf sorumlusu" },
  externalCourses: { name: "Okulda alınan dersler", description: "Okulda alınan dersin notunu etüt mesulünün girmesi" },
  successScore: { name: "Başarı skoru", description: "Öğrencinin deneme, ödev, yoklama ve not sinyallerinden başarı skoru" },
  parentReports: { name: "Veli raporları", description: "Veli karnesi, haftalık veli raporu" },
  schoolRecords: { name: "Okul kayıtları", description: "Okul not çizelgesi, okul devamsızlığı; kalma ve sorumluluk riski" },
  performanceTasks: { name: "Performans görevleri", description: "Okulun verdiği performans görevi ve projelerin takibi" },
  writtenItems: { name: "Yazılı soru analizi", description: "Yazılıda soru bazlı puan ve kazanım analizi" },
  readiness: { name: "Hazırlık matrisi", description: "AÖL hazırlık matrisi ve ders dağılımı" },
  credits: { name: "Kredi takibi", description: "AÖL resmî sonuç, kredi ve mezuniyet takibi" },
  memorization: { name: "Ezber çizelgesi", description: "Ezber ve okuma çizelgesi" },
  levelPromotion: { name: "Seviye geçişi", description: "Devre karnesi, seviye geçiş listesi" },
};

/**
 * Şu an ekranları açıp kapatan yetenekler: menü, Raporlar sekmeleri, Özet bölümleri ve yeni deneme seçenekleri
 * (app/kurum/_turler). Dönem dersleri ayrıca sunucuda yeni kaydı da engeller. Diğerleri türe özel ekranlar geldikçe
 * (kurum türleri planı, Aşama 3–4) bu listeye eklenir; o zamana kadar ayarları saklanır ama hiçbir ekranı değiştirmez.
 */
export const ACTIVE_CAPABILITIES: readonly Capability[] = [
  "commonExams", "periodCourses", "schedule", "attendance", "homework", "assessments", "yearPlan", "successScore", "parentReports",
];

/** on: açık · off: kapalı, platform yöneticisi açabilir · none: bu türde sunulmaz (açılamaz). */
export type CapabilityDefault = "on" | "off" | "none";
type Defaults = Record<Capability, CapabilityDefault>;

/** Kurum türleri planı, 2.4. Bir türün satırı değişirse `institution-types.test.ts` görüntüsü de bilerek güncellenir. */
export const TYPE_DEFAULTS: Record<InstitutionType, Defaults> = {
  MIDDLE_SCHOOL: {
    commonExams: "on", periodCourses: "none", schedule: "on", attendance: "on", homework: "on", assessments: "on", yearPlan: "on",
    mentors: "on", externalCourses: "on", successScore: "on", parentReports: "on",
    schoolRecords: "on", performanceTasks: "on", writtenItems: "off", readiness: "none", credits: "none", memorization: "none", levelPromotion: "none",
  },
  HIGH_SCHOOL: {
    commonExams: "on", periodCourses: "none", schedule: "on", attendance: "on", homework: "on", assessments: "on", yearPlan: "on",
    mentors: "on", externalCourses: "on", successScore: "on", parentReports: "on",
    schoolRecords: "on", performanceTasks: "on", writtenItems: "off", readiness: "none", credits: "none", memorization: "none", levelPromotion: "none",
  },
  OPEN_HIGH_SCHOOL: {
    commonExams: "off", periodCourses: "on", schedule: "off", attendance: "off", homework: "off", assessments: "none", yearPlan: "off",
    mentors: "off", externalCourses: "none", successScore: "none", parentReports: "on",
    schoolRecords: "none", performanceTasks: "none", writtenItems: "none", readiness: "on", credits: "on", memorization: "none", levelPromotion: "none",
  },
  INTERNAL_COURSES: {
    commonExams: "on", periodCourses: "none", schedule: "on", attendance: "on", homework: "on", assessments: "on", yearPlan: "on",
    mentors: "on", externalCourses: "off", successScore: "on", parentReports: "on",
    schoolRecords: "none", performanceTasks: "none", writtenItems: "on", readiness: "none", credits: "none", memorization: "on", levelPromotion: "on",
  },
};

/**
 * Atanmamış kayıt (türü boş; geçiş dönemi): bugünkü davranış. Bugün var olan bütün özellikler açık, dönem dersleri
 * kayıt başına açılır (eski "dönem dersleriyle deneme hazırlama" kutusu), yeni yetenekler yok.
 */
export const UNASSIGNED_DEFAULTS: Defaults = {
  commonExams: "on", periodCourses: "off", schedule: "on", attendance: "on", homework: "on", assessments: "on", yearPlan: "on",
  mentors: "on", externalCourses: "on", successScore: "on", parentReports: "on",
  schoolRecords: "none", performanceTasks: "none", writtenItems: "none", readiness: "none", credits: "none", memorization: "none", levelPromotion: "none",
};

export type Features = Partial<Record<Capability, boolean>>;
export type CapabilitySet = Record<Capability, boolean>;

export function capabilityDefaults(type: InstitutionType | null): Defaults {
  return type ? TYPE_DEFAULTS[type] : UNASSIGNED_DEFAULTS;
}

/** Veritabanındaki `features` JSON'u. Bozuk ya da bilinmeyen değer sessizce atlanır (okuma gevşek). */
export function parseFeatures(json: string | null | undefined): Features {
  let raw: unknown;
  try {
    raw = JSON.parse(json || "{}");
  } catch {
    return {};
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const features: Features = {};
  for (const [key, value] of Object.entries(raw)) if (isCapability(key) && typeof value === "boolean") features[key] = value;
  return features;
}

/** Birimin çözülmüş yetenekleri: türün varsayılanı + birim ayarı. Türde sunulmayan yetenek ayardan bağımsız kapalıdır. */
export function resolveCapabilities(type: InstitutionType | null, features: Features): CapabilitySet {
  const defaults = capabilityDefaults(type);
  return Object.fromEntries(CAPABILITIES.map((c) => [c, defaults[c] !== "none" && (features[c] ?? defaults[c] === "on")])) as CapabilitySet;
}

/**
 * Kaydedilecek birim ayarı: yalnızca türün varsayılanından farklı olanlar. Türde sunulmayan yetenek saklanmaz.
 * `chosen` içinde olmayan yetenekte mevcut ayar korunur.
 */
export function featureOverrides(type: InstitutionType | null, current: Features, chosen: Features): Features {
  const defaults = capabilityDefaults(type);
  const result: Features = {};
  for (const c of CAPABILITIES) {
    if (defaults[c] === "none") continue;
    const value = chosen[c] ?? current[c];
    if (value !== undefined && value !== (defaults[c] === "on")) result[c] = value;
  }
  return result;
}

/** Tür değişince açılacak ve kapanacak yetenekler (yönetici önizlemesi). Ayar (features) olduğu gibi kalır. */
export function capabilityChanges(from: InstitutionType | null, to: InstitutionType | null, features: Features) {
  const before = resolveCapabilities(from, features);
  const after = resolveCapabilities(to, features);
  return {
    enabled: CAPABILITIES.filter((c) => !before[c] && after[c]),
    disabled: CAPABILITIES.filter((c) => before[c] && !after[c]),
  };
}
