import { z } from "@/shared/validation";
import { normGrade, type CurriculumRow } from "../index";

/**
 * Excel hücresi ya da form alanı: sayı da gelebilir, metne çevrilir, kırpılır ve uzunsa kesilir (içe aktarma satırları
 * uzun metin yüzünden reddedilmez).
 */
const cell = (max: number) => z.unknown().optional().transform((v) => String(v ?? "").trim().slice(0, max));
const gradeCell = cell(20).transform(normGrade);

const RowInput = z.object({
  subject: cell(60),
  grade: gradeCell,
  unit: cell(120),
  topic: cell(120),
  code: cell(40),
  outcome: cell(400),
  weeks: z.unknown().optional().transform((v) => Math.round(Number(v ?? 1))),
});

/** Satırın hatası (satır numarasıyla); yoksa null. */
function rowError(r: CurriculumRow, i: number) {
  if (!r.subject || !r.grade) return `${i + 1}. satır: ders ve sınıf gerekli.`;
  if (!r.topic) return `${i + 1}. satır: konu boş.`;
  if (!(r.weeks >= 1 && r.weeks <= 20)) return `${i + 1}. satır: süre 1–20 hafta arası olmalı.`;
  return null;
}

const checkRows = (rows: CurriculumRow[], ctx: z.RefinementCtx) =>
  rows.forEach((r, i) => {
    const message = rowError(r, i);
    if (message) ctx.addIssue({ code: "custom", message });
  });

const SET_MSG = "Ders ve sınıf gerekli.";
/** Düzenleme ekranındaki set: satırların ders ve sınıfı setinkidir. */
export const SaveSetInput = z
  .object({
    subject: cell(60).refine((s) => !!s, SET_MSG),
    grade: gradeCell.refine((g) => !!g, SET_MSG),
    rows: z.array(RowInput, "Geçersiz istek.").max(500, "Bir sette en fazla 500 konu olabilir."),
  })
  .transform((b) => ({ ...b, rows: b.rows.map((r) => ({ ...r, subject: b.subject, grade: b.grade })) }))
  .superRefine((b, ctx) => checkRows(b.rows, ctx));

export const ImportInput = z.object({
  rows: z
    .array(RowInput, "İçe aktarılacak konu yok.")
    .min(1, "İçe aktarılacak konu yok.")
    .max(5000, "Tek seferde en fazla 5000 satır aktarılabilir.")
    .superRefine(checkRows),
  // "append" dışındaki her değer "replace" sayılır
  mode: z.unknown().optional().transform((m) => (m === "append" ? "append" : "replace")),
});

/** Silinecek set: kayıtlı ad ve düzey olduğu gibi. */
export const SetKeyInput = z.object({ subject: cell(60).refine((s) => !!s, SET_MSG), grade: cell(20).refine((g) => !!g, SET_MSG) });
