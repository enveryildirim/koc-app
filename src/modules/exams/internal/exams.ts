import { prisma } from "@/shared/db";
import { normalizeLevel } from "@/shared/cognitive";
import { invalid, notFound } from "@/shared/errors";
import { bookletCount, bookletLetters, choicesFor, EXAM_TYPES, gradeExam, LETTERS, parseSections, resolveScoring, setBooklet, trimBooklets, type AltBooklet, type ExamSection } from "../domain";
import { readerFormatError } from "../reader";
import { findCourse } from "@/modules/schedule/server";
import { parse } from "@/shared/validation";
import { bookletCountOf, ExamCourseInput, ExamInput, ExamUpdateInput, FormSettingsInput, ReaderFormatInput } from "./schemas";

/** Kitapçık sayısının veritabanı alanları. */
export const bookletFields = (n: number) => ({ bookletB: n > 1, booklets: Math.max(2, n) });

/** Kurumun denemesi (bölümler ayrıştırılmış, puanlama çözülmüş, sonuç sayısıyla); yoksa / başka kurumunsa null. */
export async function findExam(ownerId: string, id: string) {
  const exam = await prisma.exam.findFirst({ where: { id, ownerId }, include: { _count: { select: { results: true } } } });
  if (!exam) return null;
  const { _count, ...rest } = exam;
  const secs = parseSections(rest.sections);
  const letters = bookletLetters(bookletCount(rest));
  return { ...rest, secs, letters, scoringResolved: resolveScoring(rest.type, secs, rest.scoring), resultCount: _count.results };
}

/** Kurumun denemesi; yoksa / başka kurumunsa notFound("Bulunamadı."). */
export async function getExam(ownerId: string, id: string) {
  const exam = await findExam(ownerId, id);
  if (!exam) throw notFound();
  return exam;
}

/** Kurumun denemeleri tarihe göre (varsayılan yeniden eskiye), her biri katılım sayısı ve ortalama toplam netiyle. */
export async function listExams(ownerId: string, order: "asc" | "desc" = "desc") {
  const [exams, stats] = await Promise.all([
    prisma.exam.findMany({ where: { ownerId }, orderBy: { date: order } }),
    prisma.examResult.groupBy({ by: ["examId"], where: { exam: { ownerId } }, _count: true, _avg: { totalNet: true } }),
  ]);
  const byExam = new Map(stats.map((s) => [s.examId, s]));
  return exams.map((e) => {
    const s = byExam.get(e.id);
    return { ...e, secs: parseSections(e.sections), resultCount: s?._count ?? 0, avgNet: s ? (s._avg.totalNet ?? 0) : null };
  });
}

/** Yeni deneme: türün şablon bölümleriyle (anahtarlar boş). */
export async function createExam(ownerId: string, input: unknown) {
  const b = parse(ExamInput, input);
  const { name, type } = b;
  const t = EXAM_TYPES[type];
  const sections = t.sections.map((s) => ({ name: s.name, count: s.count, keyA: "", keyB: "" }));
  const courseId = await examCourse(ownerId, b.courseId);
  // Okuyucu (FMT) biçimi başka bir sınavdan kopyalanabilir; bölüm başlangıçları yeni sınavın bölümlerine uyarlanır
  let readerFormat = "";
  if (b.readerFrom) {
    const src = await prisma.exam.findFirst({ where: { id: b.readerFrom, ownerId }, select: { readerFormat: true, sections: true } });
    if (!src) throw invalid("Biçimi kopyalanacak sınav bulunamadı.");
    readerFormat = src.readerFormat;
  }
  return prisma.exam.create({
    data: {
      ownerId,
      name,
      type,
      date: b.date ?? new Date(),
      sections: JSON.stringify(sections),
      ...bookletFields(bookletCountOf(b, 2)),
      wrongPer: t.wrongPer,
      readerFormat,
      courseId,
    },
  });
}

/** Hocanın sınavı için ders: boş = kurum denemesi. Ders bu kurumun değilse hata. */
async function examCourse(ownerId: string, courseId: string | null) {
  if (!courseId) return null;
  const c = await findCourse(ownerId, courseId);
  if (!c) throw invalid("Ders bulunamadı.");
  return c.id;
}

/** Denemenin bağlı olduğu dersi değiştirir. Gövde: { courseId } (`null` = kurum denemesi). */
export async function setExamCourse(ownerId: string, id: string, input: unknown) {
  const { courseId } = parse(ExamCourseInput, input);
  const exam = await prisma.exam.findFirst({ where: { id, ownerId } });
  if (!exam) throw notFound();
  await prisma.exam.update({ where: { id: exam.id }, data: { courseId: await examCourse(ownerId, courseId) } });
}

/** Optik formda öğrenci numarası alanı olsun mu (kitapçık, form ve okuyucu aynı ayarı kullanır). Gövde: { studentNo: boolean } */
export async function setOmrStudentNo(ownerId: string, id: string, input: unknown) {
  const { studentNo } = parse(FormSettingsInput, input);
  const exam = await prisma.exam.findFirst({ where: { id, ownerId }, select: { id: true } });
  if (!exam) throw notFound();
  await prisma.exam.update({ where: { id: exam.id }, data: { omrStudentNo: studentNo } });
}

/**
 * Optik okuyucu (FMT) TXT biçimini kaydeder. `format: null` varsayılana döndürür.
 * Bölüm başlangıçları sınavın bölümleriyle doğrulanır (çakışma, sınır).
 */
export async function setReaderFormat(ownerId: string, id: string, input: unknown) {
  const { format: f } = parse(ReaderFormatInput, input);
  const exam = await prisma.exam.findFirst({ where: { id, ownerId } });
  if (!exam) throw notFound();
  if (f === null) {
    await prisma.exam.update({ where: { id: exam.id }, data: { readerFormat: "" } });
    return;
  }
  const secs = parseSections(exam.sections);
  const err = readerFormatError(f, secs);
  if (err) throw invalid(err);
  await prisma.exam.update({ where: { id: exam.id }, data: { readerFormat: JSON.stringify(f) } });
}

/**
 * Deneme ayarlarını ve cevap anahtarını kaydeder, ardından tüm sonuçları yeni anahtar/puanlamayla yeniden hesaplar.
 * Şıklar sınav türüne göre doğrulanır; B kitapçığı eşlemesi her soruyu bir kez içermeli; toplam ≤ 180 soru.
 */
export async function updateExam(ownerId: string, id: string, input: unknown) {
  const body = parse(ExamUpdateInput, input);
  const exam = await getExam(ownerId, id);
  const allowed = LETTERS.slice(0, choicesFor(exam.type));
  const clean = (k: string | null | undefined, n: number) =>
    (k ?? "")
      .toUpperCase()
      .replace(/[^A-E]/g, "")
      .slice(0, n);

  const n = bookletCountOf(body, bookletCount(exam));
  const letters = bookletLetters(n);
  const alts = letters.filter((b): b is AltBooklet => b !== "A");

  // Kitapçık sayısı azalıyorsa, kaldırılan kitapçıkla kaydedilmiş sonuç olmamalı (yoksa A anahtarıyla puanlanırdı).
  const orphan = await prisma.examResult.groupBy({ by: ["booklet"], where: { examId: id, booklet: { notIn: letters } }, _count: true });
  if (orphan.length) {
    const list = orphan.map((o) => `${o.booklet} kitapçıklı ${o._count} sonuç`).join(", ");
    throw invalid(`Bu denemede ${list} var. Kitapçık sayısını azaltmadan önce bu sonuçları silin.`);
  }

  const orderOf = (o: number[] | null | undefined, count: number, name: string, b: string) => {
    if (!o?.length) return undefined;
    const ok = o.length === count && new Set(o).size === count && o.every((i) => Number.isInteger(i) && i >= 0 && i < count);
    if (!ok) throw invalid(`${name}: ${b} kitapçığı eşlemesi 1–${count} arası her soruyu bir kez içermeli.`);
    return o;
  };

  const sections = body.sections.map((s, si) => {
    const { count, name } = s;
    // Havuz soruları yalnızca soru sayısı değişmediyse korunur (gönderilmediyse kayıttakiler).
    const rawItems = s.items ?? exam.secs[si]?.items;
    const items = rawItems && rawItems.length === count ? rawItems.map((x) => x.slice(0, 40)) : undefined;
    const rawTopics = s.topics;
    const rawLevels = s.levels;
    const topics = rawTopics ? Array.from({ length: count }, (_, i) => (rawTopics[i] ?? "").trim().slice(0, 80)) : undefined;
    const levels = rawLevels ? Array.from({ length: count }, (_, i) => normalizeLevel(rawLevels[i])) : undefined;
    let sec: ExamSection = {
      name,
      count,
      keyA: clean(s.keyA, count),
      keyB: "",
      ...(topics?.some(Boolean) ? { topics } : {}),
      ...(levels?.some(Boolean) ? { levels } : {}),
      ...(items ? { items } : {}),
    };
    const raw = { B: [s.keyB, s.bOrder], C: [s.keyC, s.cOrder], D: [s.keyD, s.dOrder] } as const;
    for (const b of alts) {
      const [k, o] = raw[b];
      sec = setBooklet(sec, b, clean(k, count), orderOf(o, count, name, b));
    }
    return trimBooklets(sec, n);
  });
  for (const s of sections) {
    const keys = [s.keyA, s.keyB, s.keyC ?? "", s.keyD ?? ""].join("");
    for (const ch of keys) {
      if (!allowed.includes(ch)) throw invalid(`${s.name}: '${ch}' bu sınav türünde geçerli bir şık değil (${allowed}).`);
    }
  }
  const total = sections.reduce((a, s) => a + s.count, 0);
  if (total > 180) throw invalid("Toplam soru sayısı en fazla 180 olabilir.");

  await prisma.exam.update({
    where: { id },
    data: {
      name: body.name || exam.name,
      date: body.date ?? exam.date,
      ...bookletFields(n),
      wrongPer: Math.max(0, Math.min(10, body.wrongPer ?? exam.wrongPer)),
      sections: JSON.stringify(sections),
      scoring: scoringJson(body.scoring, sections.length),
    },
  });
  await regrade(id);
}

/** Denemeyi (ve sonuçlarını) siler. */
export async function deleteExam(ownerId: string, id: string) {
  await getExam(ownerId, id);
  await prisma.exam.delete({ where: { id } });
}

/** Cevap anahtarı / puanlama değişince tüm sonuçları yeniden hesaplar. */
export async function regrade(examId: string) {
  const exam = await prisma.exam.findUniqueOrThrow({ where: { id: examId }, include: { results: true } });
  const secs = parseSections(exam.sections);
  const scoring = resolveScoring(exam.type, secs, exam.scoring);
  for (const r of exam.results) {
    const g = gradeExam(secs, r.answers, r.booklet, exam.wrongPer, scoring);
    await prisma.examResult.update({ where: { id: r.id }, data: { stats: JSON.stringify(g.stats), totalNet: g.totalNet, score: g.score } });
  }
}

/** { base, coefs } doğrulanır; geçersiz veya bölüm sayısıyla uyuşmuyorsa "" (= türün varsayılanı). */
function scoringJson(v: unknown, n: number) {
  if (!v || typeof v !== "object") return "";
  const { base, coefs } = v as { base: unknown; coefs: unknown };
  if (!Array.isArray(coefs) || coefs.length !== n) return "";
  const nums = coefs.map(Number);
  if (!Number.isFinite(Number(base)) || nums.some((c) => !Number.isFinite(c) || c < 0 || c > 100)) return "";
  return JSON.stringify({ base: Number(base), coefs: nums });
}
