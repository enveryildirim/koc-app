import { periodCourseRoster, periodCourseScopes } from "@/modules/enrollment/server";
import { prisma } from "@/shared/db";
import { ymd } from "@/shared/date";
import { conflict, invalid, notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { choicesFor, parseSections } from "../domain";

const id = z.string().min(1).max(64);
const sets = z.array(z.object({ subjectId: id, items: z.array(id).max(120) })).max(250);
export const DraftReference = z.object({ id, revision: z.number().int().positive() });
const DraftData = z.object({
  name: z.string().trim().max(120),
  date: field.ymd(),
  academicYearId: id,
  term: field.int(1, 3, "Kayıt dönemini seçin."),
  choices: z.union([z.literal(4), z.literal(5)]),
  studentIds: z.array(id).max(2000),
  sets,
  excluded: sets.default([]),
  active: z.string().max(64).default(""),
  outcome: z.string().max(64).default(""),
  search: z.string().max(120).default(""),
  usage: z.enum(["", "used", "unused"]).default(""),
});
const SaveInput = z.object({ draft: DraftReference.optional(), data: DraftData });
export type PeriodDraftData = z.output<typeof DraftData>;

function readDraft(row: { id: string; data: string; revision: number; updatedAt: Date }) {
  return { ...row, data: parse(DraftData, JSON.parse(row.data)) };
}

export async function findPeriodExamDraft(ownerId: string, draftId: string) {
  const row = await prisma.periodExamDraft.findFirst({ where: { ownerId, id: draftId } });
  return row ? readDraft(row) : null;
}

export async function listPeriodExamDrafts(ownerId: string) {
  return (await prisma.periodExamDraft.findMany({ where: { ownerId }, orderBy: { updatedAt: "desc" } })).map(readDraft);
}

export async function savePeriodExamDraft(ownerId: string, input: unknown) {
  const { draft, data } = parse(SaveInput, input);
  const row = { data: JSON.stringify(data) };
  return prisma.$transaction(async (tx) => {
    const year = await tx.academicYear.findFirst({ where: { id: data.academicYearId, ownerId }, select: { id: true } });
    if (!year) throw notFound("Eğitim yılı bulunamadı.");
    if (!draft) return readDraft(await tx.periodExamDraft.create({ data: { ...row, ownerId } }));
    const updated = await tx.periodExamDraft.updateMany({ where: { ...draft, ownerId }, data: { ...row, revision: { increment: 1 } } });
    if (!updated.count) throw conflict("Taslak değişti. Güncel taslağı açıp tekrar deneyin.");
    return readDraft(await tx.periodExamDraft.findUniqueOrThrow({ where: { id: draft.id } }));
  });
}

export async function deletePeriodExamDraft(ownerId: string, input: unknown) {
  const draft = parse(DraftReference, input);
  const removed = await prisma.periodExamDraft.deleteMany({ where: { ...draft, ownerId } });
  if (!removed.count) throw conflict("Taslak değişti veya kaldırıldı. Listeyi yenileyin.");
}

export async function copyPeriodExamToDraft(ownerId: string, examId: string) {
  const exam = await prisma.examPersonalization.findFirst({
    where: { examId, exam: { ownerId } },
    select: {
      academicYear: true, term: true, subjects: true,
      exam: { select: { name: true, type: true, sections: true } },
      participants: { where: { student: { ownerId } }, select: { studentId: true } },
    },
  });
  if (!exam) throw notFound("Deneme bulunamadı.");
  const scopes = await periodCourseScopes(ownerId);
  const scope = scopes.find((row) => row.active && row.term === exam.term)
    ?? scopes.find((row) => row.year === exam.academicYear && row.term === exam.term);
  if (!scope) throw invalid("Bu denemeyi kopyalamak için önce dönem derslerini aktarın.");
  const roster = await periodCourseRoster(ownerId, scope.academicYearId, scope.term);
  const available = new Set(roster.students.map((student) => student.id));
  const catalog = new Set(roster.subjects.map((subject) => subject.id));
  const sections = parseSections(exam.exam.sections);
  const subjects = JSON.parse(exam.subjects) as { id: string }[];
  const originalSets = subjects.map(({ id }) => ({ subjectId: id, items: sections.find((section) => section.subjectId === id)?.items ?? [] }));
  return savePeriodExamDraft(ownerId, {
    data: {
      name: `${exam.exam.name.slice(0, 110)} (kopya)`, date: ymd(), choices: choicesFor(exam.exam.type),
      academicYearId: scope.academicYearId, term: scope.term,
      studentIds: exam.participants.map((p) => p.studentId).filter((studentId) => available.has(studentId)),
      sets: originalSets.filter((set) => catalog.has(set.subjectId)),
      excluded: originalSets.filter((set) => !catalog.has(set.subjectId)),
    },
  });
}

const ExamAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("details"), name: field.text(120, "Deneme adını girin."), date: field.ymd() }),
  z.object({ action: z.literal("archive"), archived: z.boolean() }),
]);

export async function updatePeriodExamDetails(ownerId: string, examId: string, input: unknown) {
  const body = parse(ExamAction, input);
  return prisma.$transaction(async (tx) => {
    const where = { examId, exam: { ownerId } };
    if (!await tx.examPersonalization.findFirst({ where, select: { examId: true } })) throw notFound("Deneme bulunamadı.");
    if (body.action === "details") {
      await tx.exam.update({ where: { id: examId, ownerId }, data: { name: body.name, date: new Date(body.date) } });
    } else {
      await tx.examPersonalization.updateMany({ where, data: { archivedAt: body.archived ? new Date() : null } });
    }
    return { saved: true };
  });
}
