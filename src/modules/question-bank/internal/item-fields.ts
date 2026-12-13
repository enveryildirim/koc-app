import { invalid } from "@/shared/errors";
import { normalizeLevel } from "@/shared/cognitive";
import { field, parse, z } from "@/shared/validation";
import {
  ANSWERS,
  countBlanks,
  joinMarks,
  LIMITS,
  MAX_OPTIONS,
  normalizeAnswer,
  plainText,
  QUESTION_TYPES,
  searchKey,
  splitFill,
  TEXT_LIMITS,
  type QuestionContent,
  type QuestionType,
  BASIS,
  type Basis,
} from "../index";

export const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

function cleanAnswer(v: unknown) {
  const a = str(v, 1).toUpperCase();
  return (ANSWERS as readonly string[]).includes(a) ? a : "";
}

export const DIFFICULTY_MSG = "Zorluk 1, 2 ya da 3 olmalı.";
/** Metin alanı: kırpılır, `max` karakterden uzunsa kısaltılır (toplu kayıtta soru reddedilmez). */
const clipped = (max: number, message?: string) => z.string(message).nullish().transform((v) => (v ?? "").trim().slice(0, max));

/** Ders / konu / düzey / zorluk / bilişsel düzey: kesme ve yazma ekranında ortak. Zorluk verilmezse orta. */
export const TagsInput = z.object({
  subject: clipped(60, "Her soru için ders seçin.").refine(Boolean, "Her soru için ders seçin."),
  topic: clipped(120),
  grade: clipped(20),
  difficulty: z.preprocess((v) => (v === "" || v == null ? 2 : v), field.int(1, 3, DIFFICULTY_MSG)),
  level: z.string().nullish().transform(normalizeLevel),
});

const unit = z.number("Kesim kutusu geçersiz.").min(0, "Kesim kutusu geçersiz.").max(1, "Kesim kutusu geçersiz.");
const CropInput = z.object({ x: unit, y: unit, w: unit, h: unit }, "Kesim kutusu geçersiz.");

export const TranscriptContentInput = z.object({
  stem: z.string("Soru metni geçersiz.").nullish(),
  options: z.array(z.string("Şıklar geçersiz."), "Şıklar geçersiz.").nullish(),
});

/** Kesme ekranından gelen bir soru (QuestionMeta). */
export const CutInput = TagsInput.extend({
  curriculumTopicId: z.string().trim().min(1).max(100).optional(),
  page: z.number("Sayfa numarası geçersiz.").int("Sayfa numarası geçersiz.").positive("Sayfa numarası geçersiz.").nullish(),
  crop: CropInput.nullish(),
  answer: z.string("Cevap geçersiz.").nullish().transform(cleanAnswer),
  origin: z.enum(["MANUAL", "AUTO", "AI"], "Geçersiz kayıt türü.").nullish().transform((v) => v ?? "MANUAL"),
  sourceNote: z.string().nullish().transform((v) => cleanSourceNote(v)),
  transcript: TranscriptContentInput.optional(),
});

/** Yazılan sorunun içeriği (WrittenMeta'nın tür, kök, şık ve cevabı); kurallar cleanWritten'da. */
export const WrittenContentInput = z.object({
  type: z.enum(Object.keys(QUESTION_TYPES) as [QuestionType, ...QuestionType[]], "Soru türü geçersiz."),
  stem: z.string("Soru metni geçersiz.").nullish().transform((v) => v ?? ""),
  options: z.array(z.string("Şıklar geçersiz."), "Şıklar geçersiz.").nullish(),
  answer: z.union([z.string(), z.array(z.string())], "Cevap geçersiz.").nullish(),
});

/** Yazılan sorunun içerik dışı alanları (WrittenMeta). basis / answerBy / agentNote yalnızca yapay zekâ sorusunda kullanılır. */
export const WrittenExtraInput = TagsInput.extend({
  explanation: z.string("Çözüm geçersiz.").nullish().transform((v) => cleanExplanation(v)),
  sourceNote: z.string("Kaynak notu geçersiz.").nullish().transform((v) => cleanSourceNote(v)),
  agentNote: z.string().nullish().transform((v) => (v ?? "").replace(/\r\n?/g, "\n").trim().slice(0, TEXT_LIMITS.agentNote)),
  basis: z.enum(Object.keys(BASIS) as [Basis, ...Basis[]], "Geçersiz soru kaynağı (basis).").optional(),
  answerBy: z.enum(["key", "agent"], "Geçersiz cevap kaynağı (answerBy).").optional(),
});

/** Toplu kayıttaki soru listesi. */
export const batchOf = (notArray: string) =>
  z
    .array(z.unknown(), notArray)
    .min(1, "Kaydedilecek soru yok.")
    .max(LIMITS.batch, `Tek seferde en fazla ${LIMITS.batch} soru kaydedilebilir.`);

/** Ders + konu + metin + kaynak notundan arama anahtarı (searchText). */
export const searchOf = (c: { subject: string; topic: string }, text: string, sourceNote = "") => searchKey(`${c.subject}\n${c.topic}\n${text}\n${sourceNote}`);

/** Çözüm: satır sonları korunur, baştaki / sondaki boşluk atılır. */
export const cleanExplanation = (v: unknown) => String(v ?? "").replace(/\r\n?/g, "\n").trim().slice(0, TEXT_LIMITS.explanation);
export const cleanSourceNote = (v: unknown) => str(v, TEXT_LIMITS.sourceNote).replace(/\s+/g, " ");

export function cleanTranscript(input: z.output<typeof TranscriptContentInput>): QuestionContent | null {
  const stem = (input.stem ?? "").replace(/\r\n?/g, "\n").trim().slice(0, TEXT_LIMITS.stem);
  if (!stem) return null;
  const options = (input.options ?? []).map((option) => str(option, TEXT_LIMITS.option)).filter(Boolean).slice(0, MAX_OPTIONS);
  return options.length ? { stem, options } : { stem };
}

/**
 * Yazılan sorunun içeriğini ve cevabını doğrular. `label` hata iletisinin başına eklenir ("3. soru: …").
 * Görsel varsa kök boş olabilir (ör. ekran görüntüsü + yazılmış şıklar).
 */
export function cleanWritten(input: unknown, hasImage: boolean, label = "") {
  const fail = (msg: string) => invalid(label ? `${label}: ${msg}` : msg);
  let m: z.output<typeof WrittenContentInput>;
  try {
    m = parse(WrittenContentInput, input);
  } catch (e) {
    throw e instanceof Error ? fail(e.message) : e;
  }
  const type = m.type;
  const stem = joinMarks(m.stem.replace(/\r\n?/g, "\n").replace(/\s+$/, "").replace(/^\n+/, ""));
  if (stem.length > TEXT_LIMITS.stem) throw fail(`Soru metni en fazla ${TEXT_LIMITS.stem} karakter olabilir.`);
  if (!stem.trim() && !hasImage) throw fail("Soru metnini yazın ya da bir görsel ekleyin.");
  const content: QuestionContent = { stem };
  if (type === "MC") {
    const options = (m.options ?? []).map((o) => joinMarks(str(o, TEXT_LIMITS.option)));
    while (options.length > 2 && !options[options.length - 1]) options.pop();
    if (options.length < 2) throw fail("En az iki şık yazın.");
    if (options.length > MAX_OPTIONS) throw fail(`En fazla ${MAX_OPTIONS} şık olabilir.`);
    if (options.some((o) => !o)) throw fail("Boş şık bırakmayın.");
    content.options = options;
  }
  if (type === "FILL" && !countBlanks(stem)) throw fail("Boşluk doldurma sorusunda en az bir boşluk (___) olmalı.");
  const answer = normalizeAnswer(type, m.answer, content.options?.length);
  if (type === "FILL" && answer && splitFill(answer).length !== countBlanks(stem)) throw fail("Her boşluk için bir cevap girin.");
  return { type, content, answer, text: plainText(content) };
}
