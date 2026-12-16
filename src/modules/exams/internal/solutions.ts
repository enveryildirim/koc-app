import { prisma } from "@/shared/db";
import { issueSecretToken, openToken, sealToken, tokenHash } from "@/shared/secret-token";
import { notFound } from "@/shared/errors";
import { bankItemsByIds, itemImage } from "@/modules/question-bank/server";
import { answerLabel, isOptical, opticalLetter } from "@/modules/question-bank";
import { bookletCount, bookletLetters, parseSections, sectionResponses } from "../domain";
import { bookletOf } from "./from-bank";
import { parse } from "@/shared/validation";
import { SolutionsInput } from "./schemas";

/**
 * Çözüm sayfası (girişsiz, `/cozum/<token>`): kitapçığa ve karneye basılan QR'ın açtığı sayfa.
 *
 * - Denemenin anahtarı (`Exam.solutionToken`) bütün soruları açar; kitapçık `k` ile seçilir (numaralar kitapçığa göre).
 * - Sonucun anahtarı (`ExamResult.solutionToken`) yalnızca o öğrencinin yanlış ve boş bıraktığı soruları, kendi kitapçığının
 *   numaralarıyla ve verdiği cevapla açar.
 * - Öğretmen yayınlayana kadar (`solutionsOpen`) sayfa kapalıdır: QR deneme sırasında kitapçığın üstündedir.
 * - Anahtarlar ilk gerektiğinde (kitapçık / karne basılırken) üretilir; tahmin edilemez (144 bit). Basılı QR'da durdukları için
 *   süresizdir. Veritabanında özet + şifreli kopya saklanır (shared/secret-token): yeniden basımda aynı QR çıkar.
 * - Yalnızca havuzdan kurulmuş bölümlerin soruları gösterilir; öğrenci ve sonuç verisinden yalnızca öğrencinin adı görünür.
 */

/** Denemenin çözüm anahtarı; yoksa (ya da şifreli kopya açılamıyorsa) yenisini üretir. Deneme kurumun değilse null. */
export async function examSolutionToken(ownerId: string, examId: string) {
  const exam = await prisma.exam.findFirst({ where: { id: examId, ownerId, personalization: null }, select: { solutionTokenSealed: true } });
  if (!exam) return null;
  const current = openToken(exam.solutionTokenSealed);
  if (current) return current;
  const { token, hash, sealed } = issueSecretToken();
  await prisma.exam.update({ where: { id: examId }, data: { solutionTokenHash: hash, solutionTokenSealed: sealed } });
  return token;
}

/** Denemenin var olan çözüm anahtarı (üretmez); yoksa null. Sayfada bağlantıyı göstermek için. */
export async function currentExamSolutionToken(ownerId: string, examId: string) {
  const exam = await prisma.exam.findFirst({ where: { id: examId, ownerId }, select: { solutionTokenSealed: true } });
  return openToken(exam?.solutionTokenSealed);
}

/** Denemedeki her sonucun kişisel çözüm anahtarı (sonuç id → anahtar); eksikleri üretir. */
export async function resultSolutionTokens(ownerId: string, examId: string) {
  const rows = await prisma.examResult.findMany({ where: { examId, exam: { ownerId } }, select: { id: true, solutionTokenSealed: true } });
  const out = new Map<string, string>();
  for (const r of rows) {
    let token = openToken(r.solutionTokenSealed);
    if (!token) {
      const issued = issueSecretToken();
      token = issued.token;
      await prisma.examResult.update({ where: { id: r.id }, data: { solutionTokenHash: issued.hash, solutionTokenSealed: issued.sealed } });
    }
    out.set(r.id, token);
  }
  return out;
}

/** Çözümleri yayınlar / kapatır. Gövde: { open: boolean } */
export async function setSolutionsOpen(ownerId: string, examId: string, input: unknown) {
  const { open } = parse(SolutionsInput, input);
  const { count } = await prisma.exam.updateMany({ where: { id: examId, ownerId, personalization: null }, data: { solutionsOpen: open } });
  if (!count) throw notFound("Deneme bulunamadı.");
  if (open) await examSolutionToken(ownerId, examId);
}

const EXAM_SELECT = { id: true, ownerId: true, name: true, date: true, purpose: true, sections: true, bookletB: true, booklets: true, solutionsOpen: true } as const;

/** Anahtarın denemesi (ve kişisel anahtarsa sonucu). Geçersizse null. */
async function resolveToken(token: string) {
  if (!token || token.length > 64) return null;
  const hash = tokenHash(token);
  const exam = await prisma.exam.findUnique({ where: { solutionTokenHash: hash }, select: EXAM_SELECT });
  if (exam) return { exam, result: null };
  const result = await prisma.examResult.findUnique({
    where: { solutionTokenHash: hash },
    select: { id: true, booklet: true, answers: true, student: { select: { firstName: true, lastName: true } }, exam: { select: EXAM_SELECT } },
  });
  return result ? { exam: result.exam, result } : null;
}

export type SolutionQuestion = {
  no: number;
  id: string;
  type: string;
  content: Awaited<ReturnType<typeof bankItemsByIds>>[number]["content"];
  hasImage: boolean;
  widthMm: number | null;
  answer: string;
  explanation: string;
  /** Kişisel sayfada öğrencinin cevabı: "" = boş, "Çift" = çift işaret */
  given?: string;
};

/**
 * Anahtarın çözüm sayfası.
 * - `invalid`: anahtar yok;
 * - `closed`: öğretmen henüz yayınlamadı;
 * - `open`: sorular (kişiselse yalnızca yanlış ve boşlar).
 */
export async function solutionsByToken(token: string, bookletParam?: string) {
  const found = await resolveToken(token);
  if (!found) return { state: "invalid" as const };
  const { exam, result } = found;
  const head = { name: exam.name, date: exam.date, worksheet: exam.purpose === "WORKSHEET" };
  if (!exam.solutionsOpen) return { state: "closed" as const, exam: head };

  const secs = parseSections(exam.sections);
  const letters = bookletLetters(bookletCount(exam));
  const booklet = result ? result.booklet || "A" : bookletParam && (letters as string[]).includes(bookletParam) ? bookletParam : "A";
  const sections = await bookletOf(exam.ownerId, secs, booklet);

  let no = 0;
  let offset = 0;
  const out = sections.map((s, si) => {
    const sec = secs[si];
    const responses = sectionResponses(sec, booklet, result?.answers ?? "", offset);
    const questions: SolutionQuestion[] = [];
    for (const [j, response] of responses.entries()) {
      const q = s.questions[j];
      if (!q || (result && response.status !== "wrong" && response.status !== "blank")) continue;
      const { expected, answer } = response;
      const recordedAnswer = q.type === "TF" ? (expected === "A" ? "D" : expected === "B" ? "Y" : expected) : expected;
      const useSavedKey = !head.worksheet && isOptical(q.type);
      const matchesBank = !useSavedKey || opticalLetter(q.type, q.answer) === expected;
      questions.push({
        no: no + j + 1, id: q.id, type: q.type, content: q.content, hasImage: q.hasImage, widthMm: q.widthMm,
        answer: useSavedKey && expected === "?" ? "İptal" : answerLabel(q.type, useSavedKey ? recordedAnswer.trim() : q.answer),
        explanation: matchesBank ? q.explanation : "",
        ...(result ? { given: answer === " " ? "" : answer === "*" ? "Çift" : q.type === "TF" ? (answer === "A" ? "Doğru" : answer === "B" ? "Yanlış" : answer) : answer } : {}),
      });
    }
    no += sec.count;
    offset += sec.count;
    return { name: s.name, questions };
  });

  return {
    state: "open" as const,
    exam: head,
    booklet,
    letters: result ? [] : letters,
    student: result ? `${result.student.firstName} ${result.student.lastName}` : null,
    sections: out.filter((s) => s.questions.length),
    total: no,
  };
}

export type Solutions = Awaited<ReturnType<typeof solutionsByToken>>;

/** Çözüm sayfasındaki kesilmiş sorunun görseli: anahtar geçerli, çözümler açık ve soru bu denemede olmalı. */
export async function solutionImage(token: string, itemId: string) {
  const found = await resolveToken(token);
  if (!found || !found.exam.solutionsOpen) throw notFound("Görsel bulunamadı.");
  const sections = parseSections(found.exam.sections);
  const result = found.result;
  let offset = 0;
  const inExam = sections.some((section) => {
    const start = offset;
    offset += section.count;
    if (!result) return section.items?.includes(itemId);
    return sectionResponses(section, result.booklet || "A", result.answers, start).some((r, index) =>
      section.items?.[r.canonicalIndex ?? index] === itemId && (r.status === "blank" || r.status === "wrong"));
  });
  if (!inExam) throw notFound("Görsel bulunamadı.");
  return itemImage(found.exam.ownerId, itemId);
}

/** Açılışta: eski düz metin çözüm anahtarlarını özet + şifreli kopyaya taşır (instrumentation-node). Taşınan sayısını döndürür. */
export async function sealLegacySolutionTokens() {
  const exams = await prisma.exam.findMany({ where: { solutionToken: { not: null } }, select: { id: true, solutionToken: true } });
  for (const { id, solutionToken: t } of exams) {
    if (t) await prisma.exam.update({ where: { id }, data: { solutionToken: null, solutionTokenHash: tokenHash(t), solutionTokenSealed: sealToken(t) } });
  }
  const results = await prisma.examResult.findMany({ where: { solutionToken: { not: null } }, select: { id: true, solutionToken: true } });
  for (const { id, solutionToken: t } of results) {
    if (t) await prisma.examResult.update({ where: { id }, data: { solutionToken: null, solutionTokenHash: tokenHash(t), solutionTokenSealed: sealToken(t) } });
  }
  return exams.length + results.length;
}
