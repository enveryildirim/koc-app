import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { curriculumOutcomes } from "@/modules/curriculum/server";
import { findStudent } from "@/modules/enrollment/server";
import { invalid, notFound } from "@/shared/errors";
import { bankItemsByIds } from "@/modules/question-bank/server";
import { isOptical, opticalLetter, QUESTION_TYPES, type QuestionType } from "@/modules/question-bank";
import { bookletCount, bookletLetters, choicesFor, EXAM_TYPES, LETTERS, makeBooklet, mappedKey, orderFor, parseSections, setBooklet, type AltBooklet, type ExamSection } from "../domain";
import { assertExamLayout, bookletFields, regrade } from "./exams";
import { findCourse } from "@/modules/schedule/server";
import { parse, type z } from "@/shared/validation";
import { BankExamInput, bookletCountOf, PracticeBundleInput } from "./schemas";

type BankExam = z.output<typeof BankExamInput>;
type BankExamMeta = { name: string; type: string; purpose: "EXAM" | "WORKSHEET"; courseId: string | null; booklets: number; date: Date };

/** İstekteki deneme bilgileri (ad, tür, amaç, ders, kitapçık sayısı, tarih). */
async function metaOf(ownerId: string, b: BankExam): Promise<BankExamMeta> {
  let courseId: string | null = null;
  if (b.courseId) {
    const c = await findCourse(ownerId, b.courseId);
    if (!c) throw invalid("Ders bulunamadı.");
    courseId = c.id;
  }
  return { name: b.name, type: b.type, purpose: b.purpose, courseId, booklets: bookletCountOf(b, 1), date: b.date ?? new Date() };
}

/**
 * Bölümler: seçilen soruların cevapları A anahtarını, konuları konu listesini oluşturur; A dışındaki kitapçıklarda sorular
 * bölüm içinde karıştırılır. `prev` (düzenleme): soruları ve sırası aynı kalan bölümün kitapçık eşlemeleri korunur, önceden
 * denemede olan arşivlenmiş / onay bekleyen sorular kalabilir.
 */
export async function selectBankSections(
  ownerId: string,
  input: { name: string; items: string[]; subjectId?: string }[],
  m: Pick<BankExamMeta, "type" | "purpose" | "booklets">,
  prev: ExamSection[],
  db: Prisma.TransactionClient,
  maxTotal = 180,
) {
  const alts = bookletLetters(m.booklets).filter((b): b is AltBooklet => b !== "A");
  const filled = input.filter((s) => s.items.length);
  if (!filled.length) throw invalid("Bölümlere soru ekleyin.");
  const all = filled.flatMap((s) => s.items);
  if (new Set(all).size !== all.length) throw invalid("Aynı soru denemede birden fazla kez kullanılamaz.");
  if (all.length > maxTotal) throw invalid(`Toplam soru sayısı en fazla ${maxTotal} olabilir.`);
  if (filled.some((s) => s.items.length > 120)) throw invalid("Bir bölümde en fazla 120 soru olabilir.");

  const before = new Set(prev.flatMap((s) => s.items ?? []));
  const found = new Map((await bankItemsByIds(ownerId, all, db)).map((q) => [q.id, q]));
  if (found.size !== all.length) throw invalid("Seçilen sorulardan bazıları havuzda bulunamadı. Sayfayı yenileyin.");
  const fresh = [...found.values()].filter((q) => !before.has(q.id));
  if (fresh.some((q) => q.archived)) throw invalid("Seçilen sorulardan bazıları arşive kaldırılmış. Sayfayı yenileyin.");
  if (fresh.some((q) => q.pending)) throw invalid("Seçilen sorulardan bazıları henüz onaylanmamış. Soru havuzunda onaylayın.");
  const allowed = LETTERS.slice(0, choicesFor(m.type));
  const outcomes = [...found.values()].some((q) => q.curriculumTopicId) ? await curriculumOutcomes(ownerId, db) : [];
  const byOutcome = new Map(outcomes.map((row) => [row.id, row.topic]));

  let offset = 0;
  const sections = filled.map((s) => {
    const start = offset;
    offset += s.items.length;
    const qs = s.items.map((id) => {
      const q = found.get(id);
      if (!q) throw invalid("Seçilen sorulardan bazıları havuzda bulunamadı. Sayfayı yenileyin.");
      if (s.subjectId && q.subjectId !== s.subjectId) throw invalid(`${s.name}: seçilen soru bu katalog dersine ait değil.`);
      return q;
    });
    if (m.purpose === "EXAM") {
      const open = qs.findIndex((q) => !isOptical(q.type));
      if (open >= 0)
        throw invalid(`${s.name}: ${start + open + 1}. soru ${QUESTION_TYPES[qs[open].type as QuestionType]?.label.toLocaleLowerCase("tr") ?? "optikle okunamayan türde"}; sınavda yalnızca çoktan seçmeli ve doğru / yanlış sorular olabilir. Çalışma kağıdı seçebilirsiniz.`);
      const optionCounts = qs.map((q) => q.content?.options?.length ?? 0);
      const wide = optionCounts.findIndex((n) => n > allowed.length);
      if (wide >= 0) throw invalid(`${s.name}: ${start + wide + 1}. soruda ${optionCounts[wide]} şık var; bu sınav türünde en fazla ${allowed.length} şık olur.`);
    }
    const keys = qs.map((q) => opticalLetter(q.type, q.answer));
    // Çalışma kağıdında cevap zorunlu değil; eksik cevap anahtarda boşluk olarak kalır
    const missing = keys.findIndex((k) => !k);
    if (missing >= 0 && m.purpose === "EXAM") throw invalid(`${s.name}: ${start + missing + 1}. sorunun cevabı girilmemiş.`);
    const bad = keys.findIndex((k) => k && !allowed.includes(k));
    if (bad >= 0) throw invalid(`${s.name}: ${start + bad + 1}. sorunun cevabı (${keys[bad]}) bu sınav türünde yok (${allowed}).`);
    const keyA = keys.map((k) => k || " ").join("");
    const outcomeIds = qs.map((q) => q.curriculumTopicId && byOutcome.has(q.curriculumTopicId) ? q.curriculumTopicId : null);
    const topics = qs.map((q, i) => (byOutcome.get(outcomeIds[i] ?? "") ?? q.topic).slice(0, 120));
    const levels = qs.map((q) => q.level);
    let sec: ExamSection = {
      name: s.name,
      ...(s.subjectId ? { subjectId: s.subjectId } : {}),
      count: qs.length,
      keyA,
      keyB: "",
      ...(topics.some(Boolean) ? { topics } : {}),
      ...(levels.some(Boolean) ? { levels } : {}),
      items: s.items,
      outcomeIds,
    };
    const same = prev.find((p) => p.items?.length === s.items.length && p.items.every((id, i) => id === s.items[i]));
    for (const b of alts) {
      const kept = same && orderFor(same, b);
      const order = kept || makeBooklet(keyA, Math.floor(Math.random() * 233280)).order;
      sec = setBooklet(sec, b, mappedKey(keyA, order), order);
    }
    return sec;
  });
  return { sections, questions: [...found.values()] };
}

/**
 * Soru havuzundan deneme. D/Y soruları optikte A = Doğru, B = Yanlış olarak okunur. Açık uçlu ve boşluk doldurma optikle
 * okunamadığı için yalnızca çalışma kağıdına girer. Kullanım geçmişi denemelerden hesaplanır (for-bank.ts > bankUsage).
 *
 * body: { name, type, date, booklets (1–4), purpose, courseId, sections: [{ name, items: string[] }] }
 */
export async function createExamFromBank(ownerId: string, input: unknown) {
  const body = parse(BankExamInput, input);
  const m = await metaOf(ownerId, body);
  return prisma.$transaction(async (tx) => {
    if (body.targetStudentId) {
      const student = await findStudent(ownerId, body.targetStudentId, tx);
      if (!student) throw notFound("Öğrenci bulunamadı.");
      assertIndividualExam(m);
    }
    const { sections } = await selectBankSections(ownerId, body.sections, m, [], tx);
    return tx.exam.create({
      data: {
        ownerId,
        name: m.name,
        type: m.type,
        date: m.date,
        sections: JSON.stringify(sections),
        ...bookletFields(m.booklets),
        wrongPer: EXAM_TYPES[m.type].wrongPer,
        purpose: m.purpose,
        courseId: m.courseId,
        targetStudentId: body.targetStudentId,
      },
      select: { id: true },
    });
  });
}

function assertIndividualExam(m: BankExamMeta) {
  if (m.purpose !== "EXAM" || m.type !== "SERBEST" || m.courseId) {
    throw invalid("Özel deneme, öğrencinin adına serbest deneme olarak kaydedilir.");
  }
}

/**
 * Tek işlemde hem çalışma kağıdı hem tekrar denemesi oluşturur.
 * İkisinden biri doğrulamadan geçmezse (ör. denemede açık uçlu / cevapsız soru) hiçbiri kaydedilmez.
 */
export async function createPracticeBundle(ownerId: string, input: unknown) {
  const body = parse(PracticeBundleInput, input);
  let courseId: string | null = null;
  if (body.courseId) {
    const c = await findCourse(ownerId, body.courseId);
    if (!c) throw invalid("Ders bulunamadı.");
    courseId = c.id;
  }
  const date = body.date ?? new Date();
  const examBooklets = bookletCountOf(body.exam, 1);
  return prisma.$transaction(async (tx) => {
    const ws = await selectBankSections(ownerId, body.worksheet.sections, { type: "SERBEST", purpose: "WORKSHEET", booklets: 1 }, [], tx);
    const ex = await selectBankSections(ownerId, body.exam.sections, { type: body.exam.type, purpose: "EXAM", booklets: examBooklets }, [], tx);
    const worksheet = await tx.exam.create({
      data: {
        ownerId,
        name: body.worksheet.name,
        type: "SERBEST",
        date,
        sections: JSON.stringify(ws.sections),
        ...bookletFields(1),
        wrongPer: 0,
        purpose: "WORKSHEET",
        courseId,
      },
      select: { id: true, name: true },
    });
    const exam = await tx.exam.create({
      data: {
        ownerId,
        name: body.exam.name,
        type: body.exam.type,
        date,
        sections: JSON.stringify(ex.sections),
        ...bookletFields(examBooklets),
        wrongPer: EXAM_TYPES[body.exam.type].wrongPer,
        purpose: "EXAM",
        courseId,
      },
      select: { id: true, name: true },
    });
    return { worksheet, exam };
  }, { timeout: 30_000 });
}

/**
 * Havuzdan kurulmuş denemenin sorularını ve bilgilerini değiştirir (aynı body). Sonucu girilmiş denemede soru değişmez:
 * öğrencinin işaretleri soru sırasına bağlı, sorular değişirse cevaplar başka sorulara denk gelir.
 * Tür değişirse yanlış / doğru oranı türün varsayılanına döner. Bölüm yapısı (bölüm sayısı ya da soru sayıları) değişirse
 * puanlama katsayıları ve okuyucu (TXT) biçimi varsayılana döner.
 */
export async function updateExamFromBank(ownerId: string, examId: string, input: unknown) {
  const body = parse(BankExamInput, input);
  const m = await metaOf(ownerId, body);
  return prisma.$transaction(async (tx) => {
    const exam = await tx.exam.findFirst({ where: { id: examId, ownerId, personalization: null }, include: { _count: { select: { results: true } } } });
    if (!exam) throw notFound("Deneme bulunamadı.");
    if (body.targetStudentId && body.targetStudentId !== exam.targetStudentId) throw invalid("Denemenin öğrencisi değiştirilemez.");
    if (exam.targetStudentId) assertIndividualExam(m);
    const prev = parseSections(exam.sections);
    if (!prev.some((s) => s.items?.length)) throw invalid("Bu deneme soru havuzundan kurulmadığı için soruları buradan değiştirilemez.");
    const { sections } = await selectBankSections(ownerId, body.sections, m, prev, tx);
    assertExamLayout({ secs: prev, letters: bookletLetters(bookletCount(exam)), resultCount: exam._count.results }, m.booklets, sections);
    if (exam._count.results && (m.type !== exam.type || m.purpose !== exam.purpose)) {
      throw invalid("Sonucu olan denemenin türü veya amacı değiştirilemez.");
    }
    const shape = (l: ExamSection[]) => l.map((s) => s.count).join(",");
    const reshaped = shape(prev) !== shape(sections);
    await tx.exam.update({
      where: { id: examId },
      data: {
        name: m.name,
        type: m.type,
        date: body.date ?? exam.date,
        sections: JSON.stringify(exam._count.results ? prev : sections),
        ...bookletFields(m.booklets),
        purpose: m.purpose,
        courseId: m.courseId,
        ...(m.type !== exam.type ? { wrongPer: EXAM_TYPES[m.type].wrongPer, scoring: "" } : {}),
        ...(reshaped ? { scoring: "", readerFormat: "" } : {}),
      },
    });
    return { id: examId };
  }, { timeout: 30_000 });
}

/**
 * Anahtardaki cevabı havuzdakinden farklı sorular (havuzda cevap sonradan düzeltildiyse). A kitapçığı numarasıyla.
 * Silinmiş, cevapsız ya da anahtarda iptal edilmiş ("?") sorular sayılmaz.
 */
export async function examKeyDrift(ownerId: string, examId: string, db: Pick<Prisma.TransactionClient, "exam" | "questionItem"> = prisma) {
  const exam = await db.exam.findFirst({ where: { id: examId, ownerId, personalization: null }, select: { sections: true } });
  if (!exam) return [];
  const secs = parseSections(exam.sections);
  const found = new Map((await bankItemsByIds(ownerId, secs.flatMap((s) => s.items ?? []), db)).map((q) => [q.id, q]));
  const out: { section: string; si: number; j: number; no: number; was: string; now: string }[] = [];
  let no = 0;
  secs.forEach((s, si) => {
    const items = s.items ?? [];
    for (let j = 0; j < s.count; j++) {
      no++;
      if (items.length !== s.count) continue;
      const q = found.get(items[j]);
      const now = q ? opticalLetter(q.type, q.answer) : "";
      const was = s.keyA[j] ?? " ";
      if (!now || was === "?" || was === now) continue;
      out.push({ section: s.name, si, j, no, was: was.trim(), now });
    }
  });
  return out;
}

/** Anahtarı havuzdaki cevaplarla eşitler (diğer kitapçıklar eşlemeden), sonuçları yeniden puanlar. Değişen soru sayısını döndürür. */
export async function syncExamKey(ownerId: string, examId: string) {
  return prisma.$transaction(async (tx) => {
    const drift = await examKeyDrift(ownerId, examId, tx);
    if (!drift.length) return { changed: 0 };
    const exam = await tx.exam.findFirstOrThrow({ where: { id: examId, ownerId, personalization: null } });
    const n = bookletCount(exam);
    const alts = bookletLetters(n).filter((b): b is AltBooklet => b !== "A");
    const sections = parseSections(exam.sections).map((s, si) => {
      const mine = drift.filter((d) => d.si === si);
      if (!mine.length) return s;
      const a = s.keyA.padEnd(s.count, " ").split("");
      for (const d of mine) a[d.j] = d.now;
      const keyA = a.join("");
      let sec: ExamSection = { ...s, keyA };
      for (const b of alts) {
        const o = orderFor(s, b);
        if (o) sec = setBooklet(sec, b, mappedKey(keyA, o), o);
      }
      return sec;
    });
    await tx.exam.update({ where: { id: examId }, data: { sections: JSON.stringify(sections) } });
    await regrade(tx, examId);
    return { changed: drift.length };
  }, { timeout: 30_000 });
}

/** Kaynak sayfa genişliği varsayımı (A4); kesim oranından basılı genişlik hesaplanır. */
const PAGE_MM = 210;

/**
 * Kitapçık sırasıyla bölümlerin soruları. X kitapçığında j. soru = A'daki orderFor(X)[j].
 * widthMm: kesilmiş sorunun kaynaktaki genişliği (biliniyorsa); yazılan soruda content dolu gelir.
 * Yapay zekânın doldurduğu cevap ve çözüm öğretmen onaylayana kadar boş gelir.
 * Havuzdan silinmiş sorular null döner.
 */
export async function bookletOf(ownerId: string, secs: ExamSection[], booklet: string) {
  const ids = secs.flatMap((s) => s.items ?? []);
  const found = new Map((await bankItemsByIds(ownerId, ids)).map((q) => [q.id, q]));
  const widthOf = (crop: string) => {
    try {
      const w = Number(JSON.parse(crop).w);
      return w > 0 && w <= 1 ? Math.round(w * PAGE_MM) : null;
    } catch {
      return null;
    }
  };
  return secs.map((s) => {
    const items = s.items ?? [];
    const order = (items.length === s.count && orderFor(s, booklet)) || items.map((_, i) => i);
    return {
      name: s.name,
      questions: order.map((i) => {
        const q = found.get(items[i]);
        const shown = (field: "answer" | "explanation") => (q && !q.unreviewed.includes(field) ? q[field] : "");
        return q ? { id: q.id, widthMm: widthOf(q.crop), type: q.type, content: q.content, hasImage: q.hasImage, answer: shown("answer"), explanation: shown("explanation") } : null;
      }),
    };
  });
}
