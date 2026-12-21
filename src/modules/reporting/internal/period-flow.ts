/**
 * Açık lise dönem akışı (notes/aol-donem-akisi-plani.md): bir kayıt döneminin beş adımı ve her birinin durumu.
 * Dersler → soru setleri → dönem denemeleri → hazırlık → resmî sonuç. Yeni tablo yok; dönem dersi, AÖL bilgisi,
 * soru havuzu, dönem denemesi ve resmî sonuç kayıtlarından okunur. Hazırlık sayıları Özet'te zaten okunan
 * `readinessOverview`'dan gelir.
 */
import { currentPeriodScope } from "@/modules/enrollment/server";
import { OFFICIAL_PASS_SCORE } from "@/modules/enrollment";
import { prisma } from "@/shared/db";

/** Derslere göre sınavda kullanılabilir (arşivde ve onay bekleyen olmayan) ve onay bekleyen soru sayısı. */
async function questionCountsBySubject(ownerId: string, subjectIds: string[]) {
  const counts = new Map(subjectIds.map((id) => [id, { usable: 0, pending: 0 }]));
  if (!subjectIds.length) return counts;
  const rows = await prisma.questionItem.groupBy({
    by: ["subjectId", "needsReview"],
    where: { ownerId, archivedAt: null, subjectId: { in: subjectIds } },
    _count: { _all: true },
  });
  for (const row of rows) {
    const entry = row.subjectId ? counts.get(row.subjectId) : undefined;
    if (entry) entry[row.needsReview ? "pending" : "usable"] += row._count._all;
  }
  return counts;
}

export type CoverageRow = { id: string; code: string; name: string; students: number; usable: number; pending: number };

/** Dönemin dersleri, öğrenci sayısı ve havuzdaki soru sayılarıyla; sorusu en az olan ders önce. */
export async function questionCoverage(ownerId: string, scope: { academicYearId: string; term: number }): Promise<CoverageRow[]> {
  const rows = await prisma.studentPeriodCourse.groupBy({
    by: ["subjectId"],
    where: { academicYearId: scope.academicYearId, term: scope.term, student: { ownerId }, subject: { ownerId } },
    _count: { _all: true },
  });
  const ids = rows.map((r) => r.subjectId);
  const [subjects, counts] = await Promise.all([
    prisma.subject.findMany({ where: { ownerId, id: { in: ids } }, select: { id: true, code: true, name: true } }),
    questionCountsBySubject(ownerId, ids),
  ]);
  const students = new Map(rows.map((r) => [r.subjectId, r._count._all]));
  return subjects
    .map((s) => ({ ...s, students: students.get(s.id) ?? 0, usable: counts.get(s.id)?.usable ?? 0, pending: counts.get(s.id)?.pending ?? 0 }))
    .sort((a, b) => a.usable - b.usable || b.students - a.students || a.name.localeCompare(b.name, "tr"));
}

/** Seçili (yoksa etkin) kayıt döneminin akışı. `aolSync`: AÖL bilgisi ve son aktarım bilgisi de okunur. */
export async function periodFlow(ownerId: string, { aolSync, requested }: { aolSync: boolean; requested?: string }) {
  const { scope } = await currentPeriodScope(ownerId, requested);
  const logins = aolSync ? await aolLoginSummary(ownerId) : null;
  if (!scope) return { scope: null, logins, courses: null, questions: null, exams: null, official: null };
  const where = { academicYearId: scope.academicYearId, term: scope.term, student: { ownerId } };
  const [students, pairs, coverage, exams, drafts, official] = await Promise.all([
    prisma.studentPeriodCourse.groupBy({ by: ["studentId"], where }).then((r) => r.length),
    prisma.studentPeriodCourse.count({ where }),
    questionCoverage(ownerId, scope),
    prisma.examPersonalization.findMany({
      where: { academicYear: scope.year, term: scope.term, archivedAt: null, exam: { ownerId } },
      select: { _count: { select: { participants: true } }, participants: { where: { answers: { not: null } }, select: { studentId: true }, take: 1 } },
    }),
    prisma.periodExamDraft.findMany({ where: { ownerId }, select: { data: true } }),
    prisma.officialExamResult.findMany({ where, select: { score: true } }),
  ]);
  const draftCount = drafts.filter(({ data }) => {
    try {
      const d = JSON.parse(data) as { academicYearId?: string; term?: number };
      return d.academicYearId === scope.academicYearId && d.term === scope.term;
    } catch {
      return false;
    }
  }).length;
  const scored = official.filter((r) => r.score !== null);
  return {
    scope,
    logins,
    courses: { students, pairs },
    questions: { subjects: coverage.length, missing: coverage.filter((c) => c.usable === 0).length, pending: coverage.reduce((s, c) => s + c.pending, 0) },
    exams: { drafts: draftCount, exams: exams.length, withResults: exams.filter((e) => e.participants.length > 0).length },
    official: { entered: official.length, absent: official.length - scored.length, passed: scored.filter((r) => (r.score ?? 0) >= OFFICIAL_PASS_SCORE).length, scored: scored.length },
  };
}

async function aolLoginSummary(ownerId: string) {
  const [students, withLogin, failed, last] = await Promise.all([
    prisma.student.count({ where: { ownerId, external: false } }),
    prisma.studentAolLogin.count({ where: { student: { ownerId, external: false } } }),
    prisma.studentAolLogin.count({ where: { student: { ownerId, external: false }, lastSyncError: { not: "" } } }),
    prisma.studentAolLogin.aggregate({ where: { student: { ownerId } }, _max: { lastSyncAt: true } }),
  ]);
  return { students, withLogin, failed, lastSyncAt: last._max.lastSyncAt };
}
