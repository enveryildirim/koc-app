/**
 * Modül girdisi doğrulama (zod). Her modül kendi şemasını tanımlar ve girdiyi kendisi doğrular:
 * route gövdeyi olduğu gibi (`unknown`) verir, modül `parse(schema, input)` ile tipli veriye çevirir.
 *
 * - Geçersiz girdi `invalid` (400) olarak fırlatılır; ileti şemadaki Türkçe iletidir.
 *   Şemada ileti yazılmamışsa alan adıyla genel bir ileti üretilir.
 * - Alan yardımcıları (`field`) ortak kuralları tek yerde tutar: metin kırpılır, boş kimlik `null` olur,
 *   tarih `YYYY-MM-DD` ve gerçek bir gün olmalıdır.
 */
import { z } from "zod";
import { invalid } from "./errors";

export { z };

/** Girdiyi şemayla doğrular; geçersizse ilk hatanın iletisiyle `invalid` fırlatır. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input, { error: fallbackMessage });
  if (r.success) return r.data;
  throw invalid(r.error.issues[0]?.message ?? "Gönderilen veri geçersiz.");
}

function fallbackMessage(issue: { path?: PropertyKey[] }) {
  const path = (issue.path ?? []).map(String).join(".");
  return path ? `Geçersiz değer: ${path}.` : "Gönderilen veri geçersiz.";
}

const YMD = /^\d{4}-\d{2}-\d{2}$/;
/** "2026-02-30" gibi var olmayan günleri ayıklar (Date onları bir sonraki aya taşır). */
const realDay = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};

/** Ortak alan şemaları. */
export const field = {
  /** Zorunlu metin: kırpılır, boşsa `required` iletisi. */
  text: (max: number, required: string) => z.string(required).trim().min(1, required).max(max, `En fazla ${max} karakter girin.`),
  /** İsteğe bağlı metin: yoksa / `null` ise "". Kırpılır. */
  optText: (max: number) =>
    z
      .string()
      .trim()
      .max(max, `En fazla ${max} karakter girin.`)
      .nullish()
      .transform((v) => v ?? ""),
  /** Kayıt kimliği (zorunlu). */
  id: (required = "Kayıt seçin.") => z.string(required).min(1, required),
  /** İsteğe bağlı kimlik: yoksa, `null` ya da "" ise `null`. */
  optId: () =>
    z
      .string()
      .nullish()
      .transform((v) => v || null),
  /** Takvim günü `YYYY-MM-DD`. */
  ymd: (message = "Geçerli bir tarih girin.") => z.string(message).regex(YMD, message).refine(realDay, message),
  /** Tam sayı; form alanından gelen "12" gibi metinleri de kabul eder. */
  int: (min: number, max: number, message: string) => z.coerce.number(message).int(message).min(min, message).max(max, message),
  /** Kimlik listesi (yinelenenler atılır). */
  ids: (required = "Kayıt seçin.") =>
    z
      .array(z.string().min(1), required)
      .min(1, required)
      .transform((a) => [...new Set(a)]),
};
