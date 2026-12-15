import { prisma } from "@/shared/db";
import { invalid, notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { LEVEL_DECISIONS } from "../academicYear";
import { activeAcademicYear, previewAcademicYearTransfer, saveAcademicYearTransfer } from "./academicYears";

const kinds = Object.keys(LEVEL_DECISIONS) as [string, ...string[]];

const DecisionsInput = z.object({
  decisions: z.array(z.object({
    studentId: field.id("Öğrenci seçin."),
    /** null: karar kaldırılır */
    decision: z.enum(kinds, "Karar Geçer ya da Kalır olmalı.").nullable(),
    suggested: z.enum(["", ...kinds]).nullish().transform((v) => v ?? ""),
    note: field.optText(300),
  })).min(1).max(2000),
});

/** Yılın seviye geçiş kararları, öğrenciye göre. */
export async function levelDecisions(ownerId: string, academicYearId: string, studentIds?: string[]) {
  const rows = await prisma.levelDecision.findMany({
    where: { ownerId, academicYearId, ...(studentIds ? { studentId: { in: studentIds } } : {}) },
    select: { studentId: true, decision: true, suggested: true, note: true, updatedAt: true },
  });
  return new Map(rows.map((r) => [r.studentId, r]));
}

/**
 * Kararları yazar (tek ya da toplu). Gövde: { decisions: [{ studentId, decision: PASS | REPEAT | null, suggested?, note? }] }.
 * Öğrenci kurumun olmalı; null karar kaydı siler.
 */
export async function saveLevelDecisions(ownerId: string, academicYearId: string, input: unknown) {
  const { decisions } = parse(DecisionsInput, input);
  const ids = [...new Set(decisions.map((d) => d.studentId))];
  if (ids.length !== decisions.length) throw invalid("Her öğrenci için bir karar gönderin.");
  const year = await prisma.academicYear.findFirst({ where: { id: academicYearId, ownerId }, select: { id: true } });
  if (!year) throw notFound("Eğitim yılı bulunamadı.");
  const owned = await prisma.student.count({ where: { ownerId, id: { in: ids } } });
  if (owned !== ids.length) throw notFound("Öğrenci bulunamadı.");
  await prisma.$transaction(async (tx) => {
    const removed = decisions.filter((d) => d.decision === null).map((d) => d.studentId);
    if (removed.length) await tx.levelDecision.deleteMany({ where: { academicYearId, studentId: { in: removed } } });
    for (const d of decisions) {
      if (d.decision === null) continue;
      const data = { decision: d.decision, suggested: d.suggested, note: d.note };
      await tx.levelDecision.upsert({
        where: { academicYearId_studentId: { academicYearId, studentId: d.studentId } },
        create: { ownerId, academicYearId, studentId: d.studentId, ...data },
        update: data,
      });
    }
  });
  return { saved: decisions.length };
}

/**
 * Seviye geçişi için yeni yıl yerleştirme önerisi: aktif yıldan sonraki taslak yıl ve verilen öğrencilerin önerilen
 * grupları (aktarım önizlemesiyle aynı; kalan aynı adlı gruba, geçen bir üst seviyeye). Taslak yıl yoksa null.
 */
export async function promotionPlacement(ownerId: string, studentIds: string[]) {
  const source = await activeAcademicYear(ownerId);
  if (!source) return null;
  const target = await prisma.academicYear.findFirst({
    where: { ownerId, active: false, startsOn: { gt: source.endsOn } },
    orderBy: { startsOn: "asc" },
  });
  if (!target) return null;
  const preview = await previewAcademicYearTransfer(ownerId, source.id, target.id);
  const wanted = new Set(studentIds);
  return {
    source: { id: source.id, year: source.year },
    target: { id: target.id, year: target.year },
    classrooms: preview.classrooms,
    students: preview.students.filter((s) => wanted.has(s.id)).map((s) => ({ id: s.id, classroomId: s.classroomId, groupIds: s.groupIds })),
  };
}

const PlacementInput = z.object({
  targetId: field.id("Yeni eğitim yılını seçin."),
  students: z.array(z.object({ id: field.id(), classroomId: field.id("Her öğrenci için yeni grubu seçin.") })).min(1).max(2000),
});

/**
 * Kararı verilmiş öğrencileri yeni yılın gruplarına yerleştirir (aktarım kaydı). Öğrencinin ek grup önerileri korunur.
 * Gövde: { targetId, students: [{ id, classroomId }] }.
 */
export async function placePromotedStudents(ownerId: string, input: unknown) {
  const { targetId, students } = parse(PlacementInput, input);
  const source = await activeAcademicYear(ownerId);
  if (!source) throw notFound("Aktif eğitim yılı yok.");
  const decided = await prisma.levelDecision.count({ where: { ownerId, academicYearId: source.id, studentId: { in: students.map((s) => s.id) } } });
  if (decided !== students.length) throw invalid("Yalnızca kararı verilmiş öğrenciler yerleştirilebilir.");
  const preview = await previewAcademicYearTransfer(ownerId, source.id, targetId);
  const groups = new Map(preview.students.map((s) => [s.id, s.groupIds]));
  return saveAcademicYearTransfer(ownerId, targetId, {
    sourceId: source.id,
    students: students.map((s) => ({ id: s.id, classroomId: s.classroomId, groupIds: (groups.get(s.id) ?? []).filter((g) => g !== s.classroomId) })),
  });
}
