import { field, z } from "@/shared/validation";
import { EXAM_TYPES } from "../domain";

const BOOKLETS = "Kitapçık sayısı 1 ile 4 arasında olmalı.";

/** Deneme tarihi (YYYY-MM-DD, gerçek bir gün); boş / yoksa `undefined` (çağıran varsayılanı kullanır). */
const examDate = z
  .union([field.ymd("Tarih geçersiz."), z.literal("")])
  .nullish()
  .transform((d) => (d ? new Date(d) : undefined));

/** Sınav türü; yoksa SERBEST. */
const examType = z
  .string()
  .nullish()
  .transform((t) => t || "SERBEST")
  .refine((t) => !!EXAM_TYPES[t], "Geçersiz sınav türü.");

/** Kitapçık alanları: `booklets` (1–4) ya da eski `bookletB`. Hangisinin kullanılacağına `bookletCountOf` karar verir. */
const bookletShape = {
  booklets: z.coerce.number(BOOKLETS).transform(Math.round).pipe(z.number().min(1, BOOKLETS).max(4, BOOKLETS)).optional(),
  bookletB: z.boolean().optional(),
};

/** İstekteki kitapçık sayısı; booklets yoksa eski bookletB alanı, o da yoksa fallback. */
export function bookletCountOf(b: { booklets?: number; bookletB?: boolean }, fallback: number) {
  if (b.booklets !== undefined) return b.booklets;
  if (b.bookletB !== undefined) return b.bookletB ? Math.max(2, fallback) : 1;
  return fallback;
}

export const ExamInput = z.object({
  name: field.text(120, "Sınav adı gerekli."),
  type: examType,
  date: examDate,
  ...bookletShape,
  courseId: field.optId(),
  readerFrom: field.optId(),
});

const SectionInput = z.object(
  {
    name: field.optText(60).transform((n) => n || "Bölüm"),
    count: field.int(1, 120, "Bir bölümde 1 ile 120 arasında soru olabilir."),
    keyA: z.string().nullish(),
    keyB: z.string().nullish(),
    keyC: z.string().nullish(),
    keyD: z.string().nullish(),
    topics: z.array(z.string().nullish()).nullish(),
    levels: z.array(z.string().nullish()).nullish(),
    items: z.array(z.string()).nullish(),
    bOrder: z.array(z.number()).nullish(),
    cOrder: z.array(z.number()).nullish(),
    dOrder: z.array(z.number()).nullish(),
  },
  "Geçersiz istek.",
);

export const ExamUpdateInput = z.object({
  name: field.optText(120),
  date: examDate,
  ...bookletShape,
  wrongPer: z.coerce.number("Yanlış oranı geçersiz.").nullish(),
  sections: z.array(SectionInput, "Geçersiz istek."),
  /** Puanlama gevşek okunur: geçersizse türün varsayılanı (bkz. scoringJson). */
  scoring: z.unknown().optional(),
});

export const ExamCourseInput = z.object({ courseId: field.optId() });

export const FormSettingsInput = z.object({ studentNo: z.boolean().default(true) });

export const PrintSettingsInput = z.object({
  fontSize: z.enum(["normal", "large", "xlarge"]).default("normal"),
  arabicScale: z.union([z.literal(1), z.literal(1.25), z.literal(1.5), z.literal(1.75)]).default(1.25),
  density: z.enum(["normal", "compact", "tight"]).default("normal"),
  sectionBreaks: z.boolean().default(true),
  quote: z.string().max(300, "Söz en fazla 300 karakter olabilir.").default(""),
  cover: z.boolean().default(false),
  coverNotes: z.string().max(1500, "Kurallar en fazla 1500 karakter olabilir.").default(""),
  coverSignature: z.boolean().default(true),
});

export const SolutionsInput = z.object({ open: z.boolean("Geçersiz istek.") });

const col = (message: string) => z.number(message);

export const ReaderFormatInput = z.object({
  format: z
    .object(
      {
        nameStart: col("Ad soyad sütunu geçersiz."),
        nameLen: col("Ad soyad sütunu geçersiz."),
        noStart: col("Öğrenci no sütunu geçersiz."),
        noLen: col("Öğrenci no sütunu geçersiz."),
        bookletStart: col("Kitapçık sütunu geçersiz."),
        sectionStarts: z.array(z.number(), "Her bölüm için başlangıç sütunu girin."),
      },
      "Geçersiz istek.",
    )
    .nullable(),
});

/** Toplu sonuç aktarımı: satırlar gevşek okunur, eşleşmeyenler aktarımda atlanır. */
const studentNo = z
  .union([z.string(), z.number()])
  .nullish()
  .transform((v) => (v == null ? "" : String(v)));
const booklet = z
  .string()
  .nullish()
  .transform((v) => v ?? "");

export const ResultsInput = z
  .object({
    sheets: z.array(z.object({ studentNo, booklet, answers: z.array(z.array(z.number())).nullish() }), "Geçersiz istek.").nullish(),
    rows: z.array(z.object({ studentNo, booklet, answers: z.string().nullish() }), "Geçersiz istek.").nullish(),
    source: z.string().nullish(),
  })
  .refine((b) => b.sheets || b.rows, "Geçersiz istek.");

const bankSections = z
  .array(
    z.object(
      {
        name: field.optText(60).transform((n) => n || "Bölüm"),
        items: z
          .array(z.string())
          .nullish()
          .transform((a) => a ?? []),
      },
      "Geçersiz istek.",
    ),
    "En az bir bölüm gerekli.",
  )
  .min(1, "En az bir bölüm gerekli.");

export const BankExamInput = z.object({
  name: field.text(120, "Deneme adı gerekli."),
  type: examType,
  purpose: z
    .enum(["EXAM", "WORKSHEET"], "Geçersiz amaç.")
    .nullish()
    .transform((p) => p ?? "EXAM"),
  courseId: field.optId(),
  targetStudentId: field.optId(),
  ...bookletShape,
  date: examDate,
  sections: bankSections,
});

export const PracticeBundleInput = z.object({
  date: examDate,
  courseId: field.optId(),
  worksheet: z.object({
    name: field.text(120, "Çalışma kağıdı adı gerekli."),
    sections: bankSections,
  }),
  exam: z.object({
    name: field.text(120, "Deneme adı gerekli."),
    type: examType,
    ...bookletShape,
    sections: bankSections,
  }),
});
