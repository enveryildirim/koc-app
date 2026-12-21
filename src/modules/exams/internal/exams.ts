import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { endOfDay, startOfDay } from "@/shared/date";
import { normalizeLevel } from "@/shared/cognitive";
import { conflict, invalid, notFound } from "@/shared/errors";
import { bookletCount, bookletLetters, choicesFor, EXAM_TYPES, gradeExam, LETTERS, mappedKey, orderFor, parseSections, resolveScoring, setBooklet, totalQuestions, trimBooklets, type AltBooklet, type ExamSection } from "../domain";
import { assignedSections } from "../period-exam";
import { readerFormatError } from "../reader";
import { parsePrintSettings } from "../print-settings";
import { findCourse } from "@/modules/schedule/server";
import { parse } from "@/shared/validation";
import { bookletCountOf, ExamCourseInput, ExamInput, ExamUpdateInput, FormSettingsInput, PrintSettingsInput, ReaderFormatInput } from "./schemas";

/** Kitapçık sayısının veritabanı alanları. */
export const bookletFields = (n: number) => ({ bookletB: n > 1, booklets: Math.max(2, n) });

/** Kurumun denemesi (bölümler ayrıştırılmış, puanlama çözülmüş, sonuç sayısıyla); yoksa / başka kurumunsa null. */
export async function findExam(ownerId: string, id: string, db: Pick<Prisma.TransactionClient, "exam"> = prisma) {
  const exam = await db.exam.findFirst({ where: { id, ownerId, personalization: null }, include: {
    _count: { select: { results: true } },
    targetStudent: { select: { id: true, firstName: true, lastName: true, studentNo: true, classroom: { select: { name: true } } } },
  } });
  if (!exam) return null;
  const { _count, targetStudent: student, ...rest } = exam;
  const secs = parseSections(rest.sections);
  const letters = bookletLetters(bookletCount(rest));
  const targetStudent = student ? { id: student.id, name: `${student.firstName} ${student.lastName}`, studentNo: student.studentNo, className: student.classroom?.name ?? "" } : null;
  return { ...rest, targetStudent, secs, letters, scoringResolved: resolveScoring(rest.type, secs, rest.scoring), printSettingsParsed: parsePrintSettings(rest.printSettings), resultCount: _count.results };
}

/** Öğrenci kartındaki kişisel denemeler, sonucu henüz olmayanlar dahil. */
export async function individualExams(ownerId: string, studentId: string) {
  return prisma.exam.findMany({
    where: { ownerId, targetStudentId: studentId },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    select: { id: true, name: true, date: true, results: { select: { id: true, totalNet: true } } },
  });
}

/** Kurumun denemesi; yoksa / başka kurumunsa notFound("Bulunamadı."). */
export async function getExam(ownerId: string, id: string, db: Pick<Prisma.TransactionClient, "exam"> = prisma) {
  const exam = await findExam(ownerId, id, db);
  if (!exam) throw notFound();
  return exam;
}

/** Kurumun denemeleri tarihe göre (varsayılan yeniden eskiye), her biri katılım sayısı ve ortalama toplam netiyle. */
export async function listExams(ownerId: string, order: "asc" | "desc" = "desc", year?: { startsOn: string; endsOn: string } | null) {
  const where = { ownerId, date: year ? { gte: startOfDay(year.startsOn), lte: endOfDay(year.endsOn) } : undefined };
  const [exams, stats] = await Promise.all([
    prisma.exam.findMany({ where, orderBy: { date: order }, include: { personalization: {
      select: { archivedAt: true, participants: { where: { student: { ownerId } }, select: { subjectIds: true, answers: true } } },
    } } }),
    prisma.examResult.groupBy({ by: ["examId"], where: { exam: where }, _count: true, _avg: { totalNet: true } }),
  ]);
  const byExam = new Map(stats.map((s) => [s.examId, s]));
  return exams.map(({ personalization, ...e }) => {
    const s = byExam.get(e.id);
    const secs = parseSections(e.sections);
    // Kişisel denemede kitapçık: en az bir sorusu atanmış katılımcı; sonuç: cevabı kaydedilmiş kitapçık.
    const booklets = personalization?.participants.filter((p) => totalQuestions(assignedSections(secs, JSON.parse(p.subjectIds) as string[])) > 0) ?? [];
    const personal = personalization ? { booklets: booklets.length, results: booklets.filter((p) => p.answers !== null).length, archived: !!personalization.archivedAt } : null;
    return { ...e, personalization: personal, secs, resultCount: personal?.results ?? s?._count ?? 0, avgNet: s ? (s._avg.totalNet ?? 0) : null };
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
      ...bookletFields(bookletCountOf(b, 1)),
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
  const exam = await prisma.exam.findFirst({ where: { id, ownerId, personalization: null } });
  if (!exam) throw notFound();
  if (exam.targetStudentId) throw invalid("Özel deneme bir sınıf dersine bağlanamaz.");
  await prisma.exam.update({ where: { id: exam.id }, data: { courseId: await examCourse(ownerId, courseId) } });
}

/** Optik formda öğrenci numarası alanı olsun mu (kitapçık, form ve okuyucu aynı ayarı kullanır). Gövde: { studentNo: boolean } */
export async function setOmrStudentNo(ownerId: string, id: string, input: unknown) {
  const { studentNo } = parse(FormSettingsInput, input);
  const exam = await prisma.exam.findFirst({ where: { id, ownerId, personalization: null }, select: { id: true } });
  if (!exam) throw notFound();
  await prisma.exam.update({ where: { id: exam.id }, data: { omrStudentNo: studentNo } });
}

/** Kitapçık baskı ayarlarını kaydeder (yazı boyutu, Arapça ölçeği, yoğunluk, söz, kapak). */
export async function setExamPrintSettings(ownerId: string, id: string, input: unknown) {
  const settings = parse(PrintSettingsInput, input);
  const exam = await prisma.exam.findFirst({ where: { id, ownerId, personalization: null }, select: { id: true } });
  if (!exam) throw notFound();
  await prisma.exam.update({ where: { id: exam.id }, data: { printSettings: JSON.stringify(settings) } });
}

/** Kurumun yakın zamanda bir sınavda kullandığı son söz (boşsa ""). */
export async function lastExamQuote(ownerId: string, excludeExamId?: string): Promise<string> {
  const recent = await prisma.exam.findMany({
    where: { ownerId, printSettings: { not: "" }, ...(excludeExamId ? { id: { not: excludeExamId } } : {}) },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { printSettings: true },
  });
  for (const row of recent) {
    const q = parsePrintSettings(row.printSettings).quote.trim();
    if (q) return q;
  }
  return "";
}

/**
 * Optik okuyucu (FMT) TXT biçimini kaydeder. `format: null` varsayılana döndürür.
 * Bölüm başlangıçları sınavın bölümleriyle doğrulanır (çakışma, sınır).
 */
export async function setReaderFormat(ownerId: string, id: string, input: unknown) {
  const { format: f } = parse(ReaderFormatInput, input);
  const exam = await prisma.exam.findFirst({ where: { id, ownerId, personalization: null } });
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
  await prisma.$transaction(async (tx) => {
    const exam = await getExam(ownerId, id, tx);
    await writeExamUpdate(tx, exam, body);
  }, { timeout: 30_000 });
}

async function writeExamUpdate(tx: Prisma.TransactionClient, exam: Awaited<ReturnType<typeof getExam>>, body: ReturnType<typeof ExamUpdateInput.parse>) {
  const allowed = LETTERS.slice(0, choicesFor(exam.type));
  const clean = (k: string | null | undefined, n: number) =>
    (k ?? "")
      .toUpperCase()
      .replace(/[^A-E? ]/g, "")
      .slice(0, n);

  const n = bookletCountOf(body, bookletCount(exam));
  const letters = bookletLetters(n);
  const alts = letters.filter((b): b is AltBooklet => b !== "A");

  const orderOf = (o: number[] | null | undefined, count: number, name: string, b: string) => {
    if (!o?.length) return undefined;
    const ok = o.length === count && new Set(o).size === count && o.every((i) => Number.isInteger(i) && i >= 0 && i < count);
    if (!ok) throw invalid(`${name}: ${b} kitapçığı eşlemesi 1–${count} arası her soruyu bir kez içermeli.`);
    return o;
  };

  const sections = body.sections.map((s, si) => {
    const { count, name } = s;
    // Havuz soruları yalnızca soru sayısı değişmediyse korunur (gönderilmediyse kayıttakiler).
    const old = exam.secs[si];
    const rawItems = s.items ?? old?.items;
    const items = rawItems?.length === count ? rawItems : undefined;
    const rawTopics = s.topics === undefined ? old?.topics : s.topics;
    const rawLevels = s.levels === undefined ? old?.levels : s.levels;
    const topics = rawTopics ? Array.from({ length: count }, (_, i) => (rawTopics[i] ?? "").trim().slice(0, 120)) : undefined;
    const outcomeIds = items?.every((item, i) => item === old?.items?.[i]) && old?.outcomeIds?.length === count
      ? old.outcomeIds.map((id, i) => (topics?.[i] ?? "") === (old.topics?.[i] ?? "").trim() ? id : null)
      : undefined;
    const levels = rawLevels ? Array.from({ length: count }, (_, i) => normalizeLevel(rawLevels[i])) : undefined;
    let sec: ExamSection = {
      name,
      count,
      keyA: clean(s.keyA === undefined ? old?.keyA : s.keyA, count),
      keyB: "",
      ...(topics?.some(Boolean) ? { topics } : {}),
      ...(levels?.some(Boolean) ? { levels } : {}),
      ...(items ? { items } : {}),
      ...(outcomeIds ? { outcomeIds } : {}),
    };
    const raw = { B: [s.keyB, s.bOrder, old?.keyB], C: [s.keyC, s.cOrder, old?.keyC], D: [s.keyD, s.dOrder, old?.keyD] } as const;
    for (const b of alts) {
      const [k, o, savedKey] = raw[b];
      const savedOrder = old && exam.resultCount ? orderFor(old, b) : undefined;
      const order = orderOf(o === undefined ? savedOrder : o, count, name, b);
      const key = order && sec.keyA ? mappedKey(sec.keyA, order) : clean(k === undefined ? savedKey : k, count);
      sec = setBooklet(sec, b, key, order);
    }
    return trimBooklets(sec, n);
  });
  for (const s of sections) {
    const keys = [s.keyA, s.keyB, s.keyC ?? "", s.keyD ?? ""].join("");
    for (const ch of keys) {
      if (ch !== '?' && ch !== ' ' && !allowed.includes(ch)) throw invalid(`${s.name}: '${ch}' bu sınav türünde geçerli bir şık değil (${allowed}).`);
    }
  }
  const total = totalQuestions(sections);
  if (total > 180) throw invalid("Toplam soru sayısı en fazla 180 olabilir.");

  assertExamLayout(exam, n, sections);
  await tx.exam.update({
    where: { id: exam.id },
    data: {
      name: body.name || exam.name,
      date: body.date ?? exam.date,
      ...bookletFields(n),
      wrongPer: Math.max(0, Math.min(10, body.wrongPer ?? exam.wrongPer)),
      sections: JSON.stringify(sections),
      scoring: body.scoring === undefined && sections.length === exam.secs.length ? exam.scoring : scoringJson(body.scoring, sections.length),
    },
  });
  await regrade(tx, exam.id);
}

/** Her kayıtlı cevap, alındığı bölüm ve kitapçık konumuna bağlıdır. */
export function assertExamLayout(exam: Pick<Awaited<ReturnType<typeof getExam>>, "secs" | "letters" | "resultCount">, n: number, sections: ExamSection[]) {
  if (!exam.resultCount) return;
  const same = n === exam.letters.length && exam.secs.length === sections.length && exam.secs.every((before, i) => {
    const next = sections[i];
    return before.name === next.name && before.count === next.count && JSON.stringify(before.items ?? []) === JSON.stringify(next.items ?? []) &&
      exam.letters.every((booklet) => (orderFor(before, booklet) ?? []).join(",") === (orderFor(next, booklet) ?? []).join(","));
  });
  if (!same) throw conflict("Sonucu olan denemenin bölüm, soru veya kitapçık düzeni değiştirilemez. Cevap anahtarını düzeltebilir veya yeni bir deneme oluşturabilirsiniz.");
}

/** Denemeyi (ve sonuçlarını) siler. */
export async function deleteExam(ownerId: string, id: string) {
  const removed = await prisma.exam.deleteMany({ where: { id, ownerId, personalization: null } });
  if (removed.count) return;
  const personal = await prisma.examPersonalization.findFirst({ where: { examId: id, exam: { ownerId } }, select: { examId: true } });
  if (personal) throw conflict("Dönem denemeleri arşivlenebilir.");
  throw notFound("Deneme bulunamadı.");
}

/** Cevap anahtarı / puanlama değişince tüm sonuçları yeniden hesaplar. */
export async function regrade(tx: Prisma.TransactionClient, examId: string) {
  const exam = await tx.exam.findUniqueOrThrow({ where: { id: examId }, include: { results: true } });
  const secs = parseSections(exam.sections);
  const scoring = resolveScoring(exam.type, secs, exam.scoring);
  for (const r of exam.results) {
    const g = gradeExam(secs, r.answers, r.booklet, exam.wrongPer, scoring);
    await tx.examResult.update({ where: { id: r.id }, data: { stats: JSON.stringify(g.stats), totalNet: g.totalNet, score: g.score } });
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
