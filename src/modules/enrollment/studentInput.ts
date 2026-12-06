import { AppError } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";

/** Metin alanı: Excel'den sayı olarak gelen hücreler de kabul edilir; yoksa "". Kırpılır. */
const cell = z
  .union([z.string(), z.number()], "Geçersiz değer.")
  .nullish()
  .transform((v) => (v == null ? "" : String(v).trim()));

const NO_MSG = "Öğrenci numarası 1–6 haneli bir sayı olmalı (optik formda 6 hane var).";

/** Öğrenci formu / içe aktarma girdisi. */
export const StudentInput = z
  .object({
    studentNo: cell.transform((s) => s.replace(/\s+/g, "")).refine((s) => /^\d{1,6}$/.test(s), NO_MSG),
    firstName: cell,
    lastName: cell,
    classroomId: field.optId(),
    phone: cell,
    parentName: cell,
    parentPhone: cell,
    external: z
      .boolean()
      .nullish()
      .transform((v) => v ?? false),
  })
  .refine((s) => !!s.firstName && !!s.lastName, "Ad ve soyad gerekli.");

export type StudentInput = z.output<typeof StudentInput>;

/** Öğrenci girdisini doğrular ve temizler; geçersizse ilk hatanın iletisi döner (içe aktarma satır satır hata toplar). */
export function cleanStudent(input: unknown): { data?: StudentInput; error?: string } {
  try {
    return { data: parse(StudentInput, input) };
  } catch (e) {
    if (e instanceof AppError) return { error: e.message };
    throw e;
  }
}

/** Öğrenci numarasını karşılaştırma için normalize eder: rakam dışını ve baştaki sıfırları atar ("00123" → "123"). */
export const normStudentNo = (s: string) => s.replace(/\D/g, "").replace(/^0+/, "") || "0";
