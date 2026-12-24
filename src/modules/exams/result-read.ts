/**
 * Deneme sonucunu okuma (istemci + sunucu güvenli). Sonuç istatistiğinin (`ExamResult.stats`) biçimini yalnızca bu dosya bilir;
 * diğer modüller ve sayfalar sonucu buradan, bölüm anahtarıyla okur. Karar: docs/adr/0001, terimler: GLOSSARY.md › Denemeler.
 */
import { sameSubject } from "@/modules/catalog";
import type { SectionStat } from "./domain";

/* ------------------------------- Deneme türü ------------------------------- */

/** GLOSSARY.md › Deneme türü. Türü yalnızca bu fonksiyon çıkarır. */
export type ExamKind = "common" | "course" | "individual" | "period" | "worksheet";

type KindFields = { purpose: string; targetStudentId: string | null; courseId: string | null; personalization?: unknown };

export function examKind(e: KindFields): ExamKind {
  if (e.personalization) return "period";
  if (e.purpose === "WORKSHEET") return "worksheet";
  if (e.targetStudentId) return "individual";
  if (e.courseId) return "course";
  return "common";
}

/**
 * Rapora giren deneme: Başarı Skoru, analiz, veli karnesi, takip ve müfredat takibinde sayılır. Sorgu koşulu karşılığı:
 * exams/server > REPORTED_EXAM. Öğretmen sınavının bu kümede kalıp kalmayacağı açık soru (ADR-0001); ikisi birlikte değişir.
 */
export const isReportedExam = (e: KindFields) => {
  const kind = examKind(e);
  return kind === "common" || kind === "course";
};

/** Liste durumu (GLOSSARY.md › Deneme durumu). */
export type ExamStatus = "pending" | "graded" | "archived" | "worksheet";

/** Kişisel denemede bütün kitapçıkların sonucu gelince "Puanlandı"; ortak denemede ilk sonuçla. */
export function examStatus(e: {
  purpose: string;
  personalization: { archived: boolean; booklets: number; results: number } | null;
  resultCount: number;
}): ExamStatus {
  if (e.personalization?.archived) return "archived";
  if (e.purpose === "WORKSHEET") return "worksheet";
  if (e.personalization) return e.personalization.booklets > 0 && e.personalization.results >= e.personalization.booklets ? "graded" : "pending";
  return e.resultCount > 0 ? "graded" : "pending";
}

/* ------------------------------- Karşılaştırılabilir denemeler ------------------------------- */

/** Soru sayıları bu orana kadar farklı denemelerin netleri karşılaştırılır (90 ile 88 olur, 90 ile 24 olmaz). */
const LENGTH_RATIO = 0.9;

/**
 * Netleri birlikte okunabilecek denemeler: aynı tür ve benzer soru sayısı. `items` eskiden yeniye sıralıdır; en yakın
 * tarihli, en az bir benzeri olan denemenin grubu döner. Hiçbirinin benzeri yoksa yalnız son deneme kalır.
 */
export function comparableExams<T>(items: T[], of: (item: T) => { type: string; questions: number }): T[] {
  const like = (a: T) => {
    const x = of(a);
    return items.filter((b) => {
      const y = of(b);
      return x.type === y.type && Math.min(x.questions, y.questions) >= LENGTH_RATIO * Math.max(x.questions, y.questions);
    });
  };
  for (let i = items.length - 1; i >= 0; i--) {
    const group = like(items[i]);
    if (group.length >= 2) return group;
  }
  return items.slice(-1);
}

/** Grubun soru sayısı: "90" ya da "88–90". */
export function questionRange(counts: number[]) {
  const min = Math.min(...counts);
  const max = Math.max(...counts);
  return min === max ? `${min}` : `${min}–${max}`;
}

/* ------------------------------- Bölüm anahtarı ------------------------------- */

/** Bölümü tanıtan alanlar: ad ve (varsa) katalogdaki dersin kimliği. */
export type SectionRef = { name: string; subjectId?: string | null };

/**
 * Bölüm bu ders mi: iki tarafta da katalog kimliği varsa kimlik, yoksa ad (catalog > sameSubject: yazılış farkı ve eş adlar önemsiz).
 * Bölümün sırası anahtar değildir.
 */
export function sectionIsSubject(section: SectionRef, subject: { id?: string | null; name: string | null | undefined }) {
  if (section.subjectId && subject.id) return section.subjectId === subject.id;
  return sameSubject(section.name, subject.name);
}

const sameSection = (a: SectionRef, b: SectionRef) => sectionIsSubject(a, { id: b.subjectId, name: b.name });

/**
 * Bir denemenin bölümlerini sütunlara yerleştirir: her bölüm, aynı dersten olan ve bu denemede henüz kullanılmamış ilk sütuna.
 * Aynı denemede eş sayılan iki bölüm ("Matematik", "Temel Matematik") böylece tek sütuna düşmez.
 */
function place(columns: SectionRef[], sections: SectionRef[], grow: boolean) {
  const used = new Set<number>();
  return sections.map((s) => {
    const i = columns.findIndex((c, ci) => !used.has(ci) && sameSection(c, s));
    if (i >= 0) {
      used.add(i);
      return i;
    }
    if (!grow) return -1;
    columns.push({ name: s.name, subjectId: s.subjectId ?? null });
    used.add(columns.length - 1);
    return columns.length - 1;
  });
}

/** Birden çok denemenin bölüm sütunları: ilk görüldüğü sırayla, aynı ders bir kez. Sütunun adı ilk görülen bölümün adıdır. */
export function sectionColumns(sectionLists: SectionRef[][]): SectionRef[] {
  const columns: SectionRef[] = [];
  for (const sections of sectionLists) place(columns, sections, true);
  return columns;
}

/** Bir sütunun bu denemedeki karşılığı (yoksa -1). Sütunlar `sectionColumns` ile kurulmuş olmalıdır. */
export function columnIndex(columns: SectionRef[], sections: SectionRef[], column: number) {
  return place(columns, sections, false).indexOf(column);
}

/* ------------------------------- Sonuç istatistiği ------------------------------- */

/** `ExamResult.stats` → bölüm sırasıyla istatistik. Biçimi yalnızca exams yazar; bozuk kayıt hata fırlatır (sessizce sıfır gösterilmez). */
export const readStats = (stats: string) => JSON.parse(stats) as SectionStat[];

/** Sonucu sütunlara hizalar: her sütun için o bölümün istatistiği; denemede o ders yoksa null. */
export function statsByColumn(columns: SectionRef[], sections: SectionRef[], stats: string | SectionStat[]): (SectionStat | null)[] {
  const list = typeof stats === "string" ? readStats(stats) : stats;
  const out: (SectionStat | null)[] = columns.map(() => null);
  place(columns, sections, false).forEach((ci, si) => {
    if (ci >= 0) out[ci] = list[si] ?? null;
  });
  return out;
}
