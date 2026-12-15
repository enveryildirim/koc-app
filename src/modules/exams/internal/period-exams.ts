import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { periodCourseRoster } from "@/modules/enrollment/server";
import { bankImageVersion, bankPickerItems } from "@/modules/question-bank/server";
import { prisma } from "@/shared/db";
import { conflict, invalid, notFound } from "@/shared/errors";
import { decodeFormCode } from "@/shared/omr/form-code";
import { scanNumber, type ScanOutcome } from "@/shared/omr/session";
import { FORM_VERSION, MAX_QUESTIONS, type FormVersion } from "@/shared/omr/layout";
import { field, parse, z } from "@/shared/validation";
import { choicesFor, parseSections, totalQuestions } from "../domain";
import { assignedSections, periodCourseGrades, periodExamLayout } from "../period-exam";
import { periodExamScanCode } from "../form-code";
import { bookletFields } from "./exams";
import { selectBankSections } from "./from-bank";
import { marksToAnswers } from "./results";
import { ScanBatch } from "./scan-results";
import { DraftReference } from "./period-exam-drafts";
import { bankUsage } from "./for-bank";

const id = z.string().min(1).max(64);
const limit = 2000;
const ScopeInput = z.object({ academicYearId: id, term: field.int(1, 3, "Kayıt dönemini seçin.") });
const ExamInput = ScopeInput.extend({
  name: field.text(120, "Deneme adını girin."),
  date: field.ymd(),
  choices: z.union([z.literal(4), z.literal(5)]),
  studentIds: z.array(id).min(1, "En az bir öğrenci seçin.").max(2000),
  sets: z.array(z.object({ subjectId: id, items: z.array(id).max(120) })).min(1, "En az bir ders seçin.").max(250),
});
const CreateInput = ExamInput.extend({ approval: z.string().length(64), requestId: z.uuid(), draft: DraftReference.optional() });
const CandidateInput = z.object({
  subject: id, outcome: id.optional(), page: field.int(1, 10000, "Geçersiz sayfa."),
  q: z.string().trim().max(120).optional(), usage: z.enum(["used", "unused"]).optional(),
});
const AnswerInput = z.object({ answers: z.string().max(MAX_QUESTIONS), version: z.string().nullable() });
const KeyInput = z.object({ subjectId: id, key: z.string().min(1).max(120), version: z.string() });
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const resultVersion = (participant: { answers: string | null; gradedAt: Date | null }) =>
  participant.answers === null ? null : digest([participant.answers, participant.gradedAt]);

type ExamInput = z.output<typeof ExamInput>;
type ExamSubject = { id: string; name: string; code: string; initialKey: string };
type SavedQuestion = Pick<Awaited<ReturnType<typeof selectBankSections>>["questions"][number], "id" | "type" | "content" | "hasImage">;

export function periodExamRoster(ownerId: string, input: unknown) {
  const { academicYearId, term } = parse(ScopeInput, input);
  return periodCourseRoster(ownerId, academicYearId, term);
}

/** Seçicideki kartın kullanım satırı: kaç sınav veya çalışma kâğıdında kullanıldığı ve son kullanım. */
function usageLine(usage: Awaited<ReturnType<typeof bankUsage>>["usage"], id: string) {
  const row = usage[id];
  const last = row?.uses.reduce<(typeof row.uses)[number] | null>((latest, use) => !latest || use.date > latest.date ? use : latest, null);
  return { uses: row ? row.exams + row.worksheets : 0, lastUse: last ? { name: last.name, date: last.date } : null };
}

/**
 * Dönem denemesi soru seçicisinin adayları: dersin onaylı soruları; kazanım, arama (metin ya da soru kimliği) ve
 * kullanım süzgeci sayfalamadan önce uygulanır. Her soruda kullanım sayısı ve son kullanım.
 */
export async function periodExamCandidates(ownerId: string, input: unknown) {
  const { subject, outcome, page, q, usage: used } = parse(CandidateInput, input);
  const size = 30;
  const { usage } = await bankUsage(ownerId);
  const usedIds = Object.keys(usage);
  const rows = await bankPickerItems(ownerId, size + 1, [], {
    subjectIds: [subject], outcomeId: outcome, skip: (page - 1) * size, search: q,
    ...(used === "used" ? { only: usedIds } : used === "unused" ? { except: usedIds } : {}),
  });
  return { items: rows.slice(0, size).map((row) => ({ ...row, ...usageLine(usage, row.id) })), more: rows.length > size };
}

/** Taslağa kaydedilmiş soruların kartları (süzgeçten bağımsız; uygun olup olmadıkları önizlemede doğrulanır). */
export async function periodExamQuestions(ownerId: string, ids: string[]) {
  if (!ids.length) return [];
  const [rows, { usage }] = await Promise.all([bankPickerItems(ownerId, 0, [...new Set(ids)]), bankUsage(ownerId)]);
  return rows.map((row) => ({ ...row, ...usageLine(usage, row.id) }));
}

async function prepare(ownerId: string, input: ExamInput, db: Prisma.TransactionClient) {
  const { year, students, subjects } = await periodCourseRoster(ownerId, input.academicYearId, input.term, db);
  const enrolled = new Set(input.studentIds);
  const selected = students.filter((student) => enrolled.has(student.id));
  if (selected.length !== enrolled.size) throw invalid("Bazı öğrenciler seçilen dönem listesinde bulunamadı.");
  const catalog = new Map(subjects.map((subject) => [subject.id, subject]));
  const scope = input.sets.map((set) => set.subjectId);
  if (new Set(scope).size !== scope.length) throw invalid("Her ders için bir soru seti seçin.");
  const sets = input.sets.map((set) => {
    const subject = catalog.get(set.subjectId);
    if (!subject) throw invalid("Seçilen ders bu dönem listesinde bulunamadı.");
    return { ...set, name: subject.name, code: subject.code };
  });
  const eligible = new Set(selected.flatMap((student) => student.subjectIds));
  const used = sets.filter((set) => set.items.length && eligible.has(set.subjectId));
  const type = input.choices === 4 ? "PERIOD4" : "PERIOD5";
  const { sections, questions } = used.length ? await selectBankSections(ownerId, used, { type, booklets: 1, purpose: "EXAM" }, [], db, limit)
    : { sections: [], questions: [] };
  const participants = periodExamLayout(sections, scope, selected);
  const prepared = sets.map(({ subjectId, name, code }) => ({ id: subjectId, name, code, initialKey: sections.find((s) => s.subjectId === subjectId)?.keyA ?? "" }));
  const ready = participants.filter((p) => p.questionCount > 0).length;
  const problems = participants.some((p) => p.questionCount > MAX_QUESTIONS) ? [`Bir kitapçıkta en fazla ${MAX_QUESTIONS} soru olabilir.`] : [];
  if (!ready) problems.push("En az bir öğrenciye atanabilen soru seti hazırlayın.");
  const stableQuestions = [...questions].sort((a, b) => a.id.localeCompare(b.id));
  const approval = problems.length ? null : digest([input.name, input.date, input.academicYearId, input.term, type, sections, stableQuestions, participants, prepared]);
  return { year, type, sections, questions, participants, prepared, ready, problems, approval };
}

export async function previewPeriodExam(ownerId: string, input: unknown) {
  const body = parse(ExamInput, input);
  const { participants, prepared, ready, problems, approval } = await prisma.$transaction((tx) => prepare(ownerId, body, tx));
  return { participants, subjects: prepared.map(({ id, name, code }) => ({ id, name, code })), ready, problems, approval, requestId: randomUUID() };
}

export async function createPeriodExam(ownerId: string, input: unknown) {
  const body = parse(CreateInput, input);
  const requestKey = digest([ownerId, body.requestId, body.approval]);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.examPersonalization.findFirst({ where: { requestKey, exam: { ownerId } }, select: { examId: true } });
    if (existing) return { id: existing.examId };
    const prepared = await prepare(ownerId, body, tx);
    if (prepared.approval !== body.approval) throw conflict("Ders listesi veya sorular değişti. Denemeyi yeniden önizleyin.");
    if (body.draft) {
      const discarded = await tx.periodExamDraft.deleteMany({ where: { ...body.draft, ownerId } });
      if (!discarded.count) throw conflict("Taslak değişti. Güncel taslağı açıp yeniden önizleyin.");
    }
    const questions: SavedQuestion[] = prepared.questions.map(({ id, type, content, hasImage }) => ({ id, type, content, hasImage }));
    const images: Prisma.ExamQuestionImageCreateManyExamInput[] = [];
    for (const question of prepared.questions) {
      if (!question.imageKey) continue;
      const image = await bankImageVersion(ownerId, question.imageKey);
      if (!image) throw conflict("Bir soru görseline erişilemedi. Soru havuzunu kontrol edip yeniden önizleyin.");
      images.push({ itemId: question.id, mime: image.type, data: new Uint8Array(image.data) });
    }
    return tx.exam.create({
      data: {
        ownerId, name: body.name, date: new Date(body.date), type: prepared.type,
        sections: JSON.stringify(prepared.sections), wrongPer: 0, ...bookletFields(1),
        personalization: {
          create: {
            academicYear: prepared.year, term: body.term, subjects: JSON.stringify(prepared.prepared), questions: JSON.stringify(questions),
            formVersion: FORM_VERSION, requestKey,
            participants: { createMany: { data: prepared.participants.map((student) => ({
              studentId: student.id, studentNo: student.studentNo, studentName: student.name, subjectIds: JSON.stringify(student.subjectIds),
            })) } },
            ...(images.length ? { images: { createMany: { data: images } } } : {}),
          },
        },
      },
      select: { id: true },
    });
  }, { timeout: 30_000 });
}

const info = { academicYear: true, term: true, formVersion: true, subjects: true, archivedAt: true } as const;
const examFields = { id: true, name: true, type: true, date: true, wrongPer: true, sections: true } as const;
const participantFields = { studentId: true, studentName: true, studentNo: true, subjectIds: true, answers: true, gradedAt: true } as const;

export async function listPeriodExamReports(ownerId: string) {
  const exams = await prisma.examPersonalization.findMany({
    where: { exam: { ownerId } },
    select: {
      academicYear: true, term: true,
      exam: { select: { id: true, name: true, date: true } },
      _count: { select: { participants: { where: { answers: { not: null }, student: { ownerId } } } } },
    },
    orderBy: [{ exam: { date: "desc" } }, { examId: "desc" }],
  });
  return exams.map(({ exam, academicYear, term, _count }) => ({ ...exam, academicYear, term, results: _count.participants }));
}

export async function findPeriodExam(ownerId: string, examId: string, studentId?: string) {
  const row = await prisma.examPersonalization.findFirst({
    where: { examId, exam: { ownerId } },
    select: { ...info, exam: { select: examFields },
      participants: { where: { student: { ownerId }, studentId }, select: participantFields, orderBy: [{ studentName: "asc" }, { studentId: "asc" }] } },
  });
  if (!row) return null;
  const sections = parseSections(row.exam.sections);
  const subjects = JSON.parse(row.subjects) as ExamSubject[];
  const participants = row.participants.map((p) => {
    const subjectIds = JSON.parse(p.subjectIds) as string[];
    const assigned = assignedSections(sections, subjectIds);
    const grades = periodCourseGrades(assigned, p.answers, row.exam.wrongPer);
    return {
      ...p, subjectIds, assigned, grades, questionCount: totalQuestions(assigned),
      version: resultVersion(p),
    };
  });
  return {
    ...row.exam, academicYear: row.academicYear, term: row.term, formVersion: row.formVersion as FormVersion, archivedAt: row.archivedAt, participants, subjects, sections,
    keys: sections.flatMap((s) => s.subjectId ? [{ subjectId: s.subjectId, name: s.name, key: s.keyA, version: digest(s.keyA) }] : []),
  };
}

export type PeriodExam = NonNullable<Awaited<ReturnType<typeof findPeriodExam>>>;

export async function periodExamPrint(ownerId: string, examId: string, studentId?: string) {
  const record = await prisma.examPersonalization.findFirst({
    where: { examId, exam: { ownerId }, ...(studentId ? { participants: { some: { studentId, student: { ownerId } } } } : {}) },
    select: {
      formVersion: true, questions: true, exam: { select: examFields },
      participants: {
        where: { student: { ownerId }, ...(studentId ? { studentId } : {}) },
        select: { studentId: true, studentName: true, studentNo: true, subjectIds: true },
        orderBy: [{ studentName: "asc" }, { studentId: "asc" }],
      },
    },
  });
  if (!record) return null;
  const sections = parseSections(record.exam.sections);
  const questions = Object.fromEntries((JSON.parse(record.questions) as SavedQuestion[]).map((q) => [q.id, q]));
  const participants = record.participants.flatMap((p) => {
    const assigned = assignedSections(sections, JSON.parse(p.subjectIds) as string[]);
    return assigned.length ? [{ ...p, assigned }] : [];
  });
  return { exam: record.exam, formVersion: record.formVersion as FormVersion, questions, participants };
}

export async function periodExamImage(ownerId: string, examId: string, itemId: string) {
  const image = await prisma.examQuestionImage.findFirst({ where: { examId, itemId, exam: { exam: { ownerId } } }, select: { data: true, mime: true } });
  if (!image) throw notFound("Soru görseli bulunamadı.");
  return image;
}

async function participantForEntry(ownerId: string, examId: string, studentId: string, tx: Prisma.TransactionClient) {
  const row = await tx.examParticipant.findFirst({
    where: { studentId, examId, exam: { exam: { ownerId } }, student: { ownerId } },
    include: { exam: { select: { exam: { select: examFields } } } },
  });
  if (!row) throw notFound("Katılımcı bulunamadı.");
  const exam = row.exam.exam;
  const sections = assignedSections(parseSections(exam.sections), JSON.parse(row.subjectIds) as string[]);
  if (!sections.length) throw invalid("Bu öğrenciye kitapçık atanmamış.");
  return { row, exam, sections, count: totalQuestions(sections), choices: choicesFor(exam.type) };
}

async function persistAnswers(tx: Prisma.TransactionClient, examId: string, studentId: string, answers: string) {
  return tx.examParticipant.update({ where: { examId_studentId: { examId, studentId } }, data: { answers, gradedAt: new Date() } });
}

export async function savePeriodExamAnswers(ownerId: string, examId: string, studentId: string, input: unknown) {
  const body = parse(AnswerInput, input);
  return prisma.$transaction(async (tx) => {
    const participant = await participantForEntry(ownerId, examId, studentId, tx);
    const answers = body.answers.toUpperCase().replace(/[-.]/g, " ");
    if (answers.length !== participant.count || !new RegExp(`^[A-${participant.choices === 4 ? "D" : "E"} *]+$`).test(answers)) {
      throw invalid("Cevap sayısı veya şıklar öğrencinin kitapçığıyla eşleşmiyor.");
    }
    if (participant.row.answers === answers) return { saved: true };
    if (body.version !== resultVersion(participant.row)) throw conflict("Öğrenci sonucu değişti. Sayfayı yenileyip tekrar deneyin.");
    await persistAnswers(tx, examId, studentId, answers);
    return { saved: true };
  });
}

export async function savePeriodExamScans(ownerId: string, examId: string, studentId: string, input: unknown) {
  const { sheets } = parse(ScanBatch, input);
  return prisma.$transaction(async (tx) => {
    const { row, exam, sections, count, choices } = await participantForEntry(ownerId, examId, studentId, tx);
    const code = periodExamScanCode(examId, studentId, exam.type, sections);
    const studentNo = scanNumber(row.studentNo);
    const version = resultVersion(row);
    const outcomes: ScanOutcome[] = [];
    for (const sheet of sheets) {
      const { key } = sheet;
      const paper = decodeFormCode(sheet.paperCode ?? "");
      if (paper?.mode !== "p" || paper.examCode !== code) { outcomes.push({ key, status: "form" }); continue; }
      if (!studentNo || scanNumber(sheet.studentNo) !== studentNo || (sheet.paperStudentNo && scanNumber(sheet.paperStudentNo) !== studentNo)) {
        outcomes.push({ key, status: "student" });
        continue;
      }
      if (sheet.booklet !== "A") { outcomes.push({ key, status: "booklet" }); continue; }
      if (sheets.length !== 1) { outcomes.push({ key, status: "duplicate" }); continue; }
      if (sheet.answers.length !== count || sheet.answers.some((marks) => new Set(marks).size !== marks.length || marks.some((mark) => mark >= choices))) {
        outcomes.push({ key, status: "answers" });
        continue;
      }
      const answers = marksToAnswers(sheet.answers);
      if (version && row.answers === answers) { outcomes.push({ key, status: "saved", version }); continue; }
      if (version && version !== sheet.replace) { outcomes.push({ key, status: "existing", version }); continue; }
      const saved = await persistAnswers(tx, examId, studentId, answers);
      outcomes.push({ key, status: "saved", version: digest([saved.answers, saved.gradedAt]) });
    }
    return { outcomes };
  });
}

export async function correctPeriodExamKey(ownerId: string, examId: string, input: unknown) {
  const body = parse(KeyInput, input);
  return prisma.$transaction(async (tx) => {
    const exam = await tx.exam.findFirst({ where: { ownerId, id: examId, personalization: { isNot: null } }, select: examFields });
    if (!exam) throw notFound("Deneme bulunamadı.");
    const sections = parseSections(exam.sections);
    const section = sections.find((s) => s.subjectId === body.subjectId);
    if (!section) throw notFound("Ders bulunamadı.");
    const key = body.key.toUpperCase();
    if (key.length !== section.count || !new RegExp(`^[A-${choicesFor(exam.type) === 4 ? "D" : "E"}?]+$`).test(key)) throw invalid("Anahtar soru sayısıyla ve izin verilen şıklarla eşleşmeli.");
    if (key === section.keyA) return { saved: true };
    if (body.version !== digest(section.keyA)) throw conflict("Cevap anahtarı değişti. Sayfayı yenileyip tekrar deneyin.");
    section.keyA = key;
    await tx.exam.update({ where: { id: exam.id }, data: { sections: JSON.stringify(sections) } });
    return { saved: true };
  });
}

export async function studentPeriodExamHistory(ownerId: string, studentId: string) {
  const participations = await prisma.examParticipant.findMany({
    where: { studentId, student: { ownerId }, exam: { exam: { ownerId } } },
    select: { answers: true, subjectIds: true, exam: { select: { subjects: true, exam: { select: examFields } } } },
    orderBy: [{ exam: { exam: { date: "desc" } } }, { examId: "desc" }],
  });
  const bySubject = new Map<string, { id: string; name: string; attempts: { examId: string; exam: string; date: Date; questions: number | null; score: number | null; status: "graded" | "pending" | "missing" }[] }>();
  for (const row of participations) {
    const exam = row.exam.exam;
    const ids = JSON.parse(row.subjectIds) as string[];
    const sections = assignedSections(parseSections(exam.sections), ids);
    const grades = periodCourseGrades(sections, row.answers, exam.wrongPer);
    for (const subject of (JSON.parse(row.exam.subjects) as ExamSubject[]).filter((s) => ids.includes(s.id))) {
      const index = sections.findIndex((s) => s.subjectId === subject.id);
      const history = bySubject.get(subject.id) ?? { id: subject.id, name: subject.name, attempts: [] };
      history.attempts.push({
        examId: exam.id, exam: exam.name, date: exam.date, questions: sections[index]?.count ?? null,
        score: grades?.[index]?.score ?? null,
        status: index < 0 ? "missing" : grades ? "graded" : "pending",
      });
      bySubject.set(subject.id, history);
    }
  }
  return [...bySubject.values()].sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

/**
 * Veli raporu için öğrencilerin tarih aralığındaki puanlanmış dönem denemeleri (sonucu girilmemiş olan listelenmez).
 * Her deneme yalnızca öğrencinin kitapçığındaki dersleri taşır.
 */
export async function periodExamResultsForStudents(ownerId: string, studentIds: string[], from: Date, to: Date) {
  if (!studentIds.length) return new Map<string, PeriodExamResultSummary[]>();
  const rows = await prisma.examParticipant.findMany({
    where: { studentId: { in: studentIds }, answers: { not: null }, student: { ownerId }, exam: { exam: { ownerId, date: { gte: from, lte: to } } } },
    select: { studentId: true, answers: true, subjectIds: true, exam: { select: { subjects: true, exam: { select: { id: true, name: true, date: true, sections: true, wrongPer: true } } } } },
    orderBy: [{ exam: { exam: { date: "asc" } } }, { examId: "asc" }],
  });
  const byStudent = new Map<string, PeriodExamResultSummary[]>();
  for (const row of rows) {
    const exam = row.exam.exam;
    const sections = assignedSections(parseSections(exam.sections), JSON.parse(row.subjectIds) as string[]);
    const grades = periodCourseGrades(sections, row.answers, exam.wrongPer);
    if (!sections.length || !grades) continue;
    const subjects = new Map((JSON.parse(row.exam.subjects) as ExamSubject[]).map((s) => [s.id, s]));
    const list = byStudent.get(row.studentId) ?? [];
    list.push({
      examId: exam.id, name: exam.name, date: exam.date,
      courses: sections.map((section, index) => {
        const subject = section.subjectId ? subjects.get(section.subjectId) : undefined;
        const grade = grades[index];
        return { name: section.name, code: subject?.code ?? null, count: section.count, d: grade.d, y: grade.y, b: grade.b, score: grade.score };
      }),
    });
    byStudent.set(row.studentId, list);
  }
  return byStudent;
}

export type PeriodExamResultSummary = {
  examId: string; name: string; date: Date;
  courses: { name: string; code: string | null; count: number; d: number; y: number; b: number; score: number | null }[];
};

/** Bir öğrencinin bir dersteki son puanlanmış dönem denemesi ve ondan önceki puanı (hazırlık matrisi). */
export type LatestPeriodScore = { score: number; previous: number | null; examId: string; exam: string; date: Date };

/**
 * Kayıt döneminin (eğitim yılı + dönem) dönem denemelerinden her öğrencinin her dersteki son puanı. Sonucu girilmemiş
 * ya da o dersin puanlanmadığı deneme atlanır; `previous` aynı dersin bir önceki puanıdır. Anahtar: öğrenci → ders.
 */
export async function latestPeriodScores(ownerId: string, scope: { year: number; term: number }, studentIds?: string[]) {
  const rows = await prisma.examParticipant.findMany({
    where: {
      answers: { not: null }, student: { ownerId }, ...(studentIds ? { studentId: { in: studentIds } } : {}),
      exam: { academicYear: scope.year, term: scope.term, exam: { ownerId } },
    },
    select: { studentId: true, answers: true, subjectIds: true, exam: { select: { exam: { select: { id: true, name: true, date: true, sections: true, wrongPer: true } } } } },
    orderBy: [{ exam: { exam: { date: "desc" } } }, { examId: "desc" }],
  });
  const result = new Map<string, Map<string, LatestPeriodScore>>();
  for (const row of rows) {
    const exam = row.exam.exam;
    const sections = assignedSections(parseSections(exam.sections), JSON.parse(row.subjectIds) as string[]);
    const grades = periodCourseGrades(sections, row.answers, exam.wrongPer);
    if (!grades) continue;
    const scores = result.get(row.studentId) ?? new Map<string, LatestPeriodScore>();
    sections.forEach((section, index) => {
      const score = grades[index]?.score;
      if (!section.subjectId || score === null || score === undefined) return;
      const latest = scores.get(section.subjectId);
      if (!latest) scores.set(section.subjectId, { score, previous: null, examId: exam.id, exam: exam.name, date: exam.date });
      else if (latest.previous === null && latest.examId !== exam.id) latest.previous = score;
    });
    result.set(row.studentId, scores);
  }
  return result;
}
