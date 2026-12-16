/** Öğrenci sayfası: bir öğrencinin tüm deneme, ödev ve devam kayıtları. */
import { prisma } from "@/shared/db";
import { isReportedExam, parseSections, round2, sectionColumns, statsByColumn, totalQuestions } from "@/modules/exams";
import { attendanceSummary, homeworkSummary } from "./summary";

const mean = (a: number[]) => (a.length ? round2(a.reduce((s, x) => s + x, 0) / a.length) : null);

type ResultRow = { id: string; examId: string; stats: string; totalNet: number; score: number; exam: { type: string; sections: string; purpose: string; targetStudentId: string | null; courseId: string | null } };

/**
 * Rapora giren deneme sonuçları türe göre (birleştirilmiş görünüm). Bölüm netleri derse göre hizalanır (bölüm anahtarı,
 * GLOSSARY.md): aynı türdeki denemelerin bölümleri farklı olabilir; denemede olmayan bölüm `null`, ortalamaya girmez.
 */
export function resultsByType<R extends ResultRow>(results: R[]) {
  const groups = new Map<string, R[]>();
  for (const r of results) if (isReportedExam(r.exam)) groups.set(r.exam.type, [...(groups.get(r.exam.type) ?? []), r]);
  return [...groups].map(([type, list]) => {
    const secs = list.map((r) => parseSections(r.exam.sections));
    const columns = sectionColumns(secs);
    const rows = list.map((r, i) => ({ result: r, nets: statsByColumn(columns, secs[i], r.stats).map((x) => (x ? x.net : null)) }));
    return {
      type,
      sections: columns.map((c) => c.name),
      rows,
      avgNets: columns.map((_, ci) => mean(rows.flatMap((x) => (x.nets[ci] === null ? [] : [x.nets[ci]])))),
      avgTotal: mean(list.map((r) => r.totalNet)),
      avgScore: mean(list.map((r) => r.score)),
      maxNet: Math.max(...secs.map(totalQuestions)),
    };
  });
}

/**
 * Kurumun öğrencisinin deneme sonuçları (tarih sırasıyla), ödevleri (yeniden eskiye)
 * ve yoklamaları (devamsızlıklar yeniden eskiye). Başka kurumun öğrencisi için kayıt dönmez.
 */
export async function studentOverview(ownerId: string, studentId: string) {
  const own = { studentId, student: { ownerId } };
  const [results, homeworks, attendances] = await Promise.all([
    prisma.examResult.findMany({ where: own, include: { exam: true }, orderBy: { exam: { date: "asc" } } }),
    prisma.homeworkStatus.findMany({ where: own, include: { homework: true }, orderBy: { homework: { dueDate: "desc" } } }),
    prisma.attendance.findMany({ where: own, include: { session: true } }),
  ]);
  return {
    results,
    examsByType: resultsByType(results),
    homework: { ...homeworkSummary(homeworks), list: homeworks },
    attendance: {
      ...attendanceSummary(attendances),
      absences: attendances.filter((a) => a.status !== "PRESENT").sort((a, b) => b.session.date.localeCompare(a.session.date)),
    },
  };
}
