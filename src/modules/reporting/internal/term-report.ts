import { activeAcademicYear, findAcademicTerm, getClassroom, levelDecisions, listStudents } from "@/modules/enrollment/server";
import { prisma } from "@/shared/db";
import { notFound } from "@/shared/errors";
import { endOfDay, startOfDay } from "@/shared/date";
import { field, parse, z } from "@/shared/validation";
import { attendanceSummary } from "./summary";
import {
  CONDUCT_KEYS, memorizationSummary, normalizePromotion, percentAverage, promotionSuggestion, type PromotionThresholds,
} from "../term-report";

/** Teslim günü (sunucu saatiyle; ödev teslimi o saatle 23.59 olarak yazılır). */
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

type ScoreRow = { percent: number | null; absent: boolean; course: string };

function byCourse(rows: ScoreRow[]) {
  const names = [...new Set(rows.map((r) => r.course))].sort((a, b) => a.localeCompare(b, "tr"));
  return {
    average: percentAverage(rows),
    count: rows.filter((r) => !r.absent && r.percent !== null).length,
    courses: names.map((name) => {
      const list = rows.filter((r) => r.course === name);
      return { name, average: percentAverage(list), count: list.filter((r) => !r.absent && r.percent !== null).length };
    }),
  };
}

/**
 * Öğrencilerin [from, to] arasındaki kayıt özeti: devam (bütün yoklamaları), şifâhî (sözlü) ve tahriri (yazılı)
 * ortalamaları ders ders, teslimi aralıkta olan ezber parçaları. Devre karnesi ve seviye geçiş önerisi kullanır.
 * Dönen fonksiyon öğrencinin özetini verir (kaydı yoksa boş özet).
 */
export async function recordSummaries(ownerId: string, studentIds: string[], from: string, to: string, today: string) {
  const [attendance, scores, memorization] = await Promise.all([
    prisma.attendance.findMany({
      where: { studentId: { in: studentIds }, session: { ownerId, date: { gte: from, lte: to } } },
      select: { studentId: true, status: true },
    }),
    prisma.assessmentScore.findMany({
      where: { studentId: { in: studentIds }, assessment: { ownerId, date: { gte: from, lte: to }, type: { in: ["ORAL", "WRITTEN"] } } },
      select: { studentId: true, percent: true, absent: true, assessment: { select: { type: true, course: { select: { name: true } } } } },
    }),
    prisma.homeworkStatus.findMany({
      where: { studentId: { in: studentIds }, homework: { ownerId, kind: "MEMORIZATION", dueDate: { gte: startOfDay(from), lte: endOfDay(to) } } },
      select: { studentId: true, status: true, homework: { select: { title: true, dueDate: true } } },
      orderBy: { homework: { dueDate: "asc" } },
    }),
  ]);
  return (id: string) => {
    const mine = scores.filter((s) => s.studentId === id).map((s) => ({ percent: s.percent, absent: s.absent, course: s.assessment.course.name, type: s.assessment.type }));
    const parts = memorization.filter((m) => m.studentId === id).map((m) => ({ title: m.homework.title, due: localDay(m.homework.dueDate), status: m.status }));
    return {
      attendance: attendanceSummary(attendance.filter((a) => a.studentId === id)),
      oral: byCourse(mine.filter((s) => s.type === "ORAL")),
      written: byCourse(mine.filter((s) => s.type === "WRITTEN")),
      memorization: { ...memorizationSummary(parts, today), parts },
    };
  };
}

/**
 * Devre karnesi: grubun öğrencileri, seçili dönemdeki (devre) kayıt özeti ve hocanın adab notu ile görüşü.
 * Dönem başka kurumunsa ya da grup bulunamazsa notFound.
 */
export async function termReport(ownerId: string, classroomId: string, termId: string, today: string) {
  const [term, classroom, institution] = await Promise.all([
    findAcademicTerm(ownerId, termId),
    getClassroom(ownerId, classroomId),
    prisma.institution.findUniqueOrThrow({ where: { id: ownerId }, select: { name: true } }),
  ]);
  if (!term) throw notFound("Dönem bulunamadı.");
  const students = await listStudents(ownerId, { inClass: classroom.id }, "name");
  const ids = students.map((s) => s.id);
  const [summaryOf, notes] = await Promise.all([
    recordSummaries(ownerId, ids, term.startsOn, term.endsOn, today),
    prisma.termReportNote.findMany({ where: { ownerId, termId: term.id, studentId: { in: ids } }, select: { studentId: true, conduct: true, comment: true } }),
  ]);
  const noteOf = new Map(notes.map((n) => [n.studentId, n]));
  return {
    institution: institution.name,
    term: { id: term.id, name: term.name, startsOn: term.startsOn, endsOn: term.endsOn },
    classroom: { id: classroom.id, name: classroom.name },
    students: students.map((st) => ({
      id: st.id,
      name: `${st.firstName} ${st.lastName}`,
      studentNo: st.studentNo,
      ...summaryOf(st.id),
      conduct: noteOf.get(st.id)?.conduct ?? "",
      comment: noteOf.get(st.id)?.comment ?? "",
    })),
  };
}
export type TermReport = Awaited<ReturnType<typeof termReport>>;

const NoteInput = z.object({
  termId: field.id("Dönem seçin."),
  studentId: field.id("Öğrenci seçin."),
  conduct: z.enum(["", ...CONDUCT_KEYS], "Geçersiz adab notu.").nullish().transform((v) => v ?? ""),
  comment: field.optText(1000),
});

/** Adab notu ve hoca görüşünü yazar. Gövde: { termId, studentId, conduct, comment }. İkisi de boşsa kayıt silinir. */
export async function saveTermReportNote(ownerId: string, input: unknown) {
  const b = parse(NoteInput, input);
  const [term, student] = await Promise.all([
    findAcademicTerm(ownerId, b.termId),
    prisma.student.findFirst({ where: { id: b.studentId, ownerId }, select: { id: true } }),
  ]);
  if (!term) throw notFound("Dönem bulunamadı.");
  if (!student) throw notFound("Öğrenci bulunamadı.");
  const where = { termId_studentId: { termId: term.id, studentId: student.id } };
  if (!b.conduct && !b.comment) {
    await prisma.termReportNote.deleteMany({ where: { termId: term.id, studentId: student.id } });
    return { saved: true };
  }
  const data = { conduct: b.conduct, comment: b.comment };
  await prisma.termReportNote.upsert({ where, create: { ownerId, termId: term.id, studentId: student.id, ...data }, update: data });
  return { saved: true };
}

const PROMOTION_KEY = "levelPromotion";

export async function promotionSettings(ownerId: string): Promise<PromotionThresholds> {
  const row = await prisma.setting.findUnique({ where: { ownerId_key: { ownerId, key: PROMOTION_KEY } } });
  try {
    return normalizePromotion(row ? JSON.parse(row.value) : null);
  } catch {
    return normalizePromotion(null);
  }
}

const PromotionInput = z.object({
  minAttendance: field.int(0, 100, "Devam eşiği 0–100 arasında olmalı."),
  minOral: field.int(0, 100, "Şifâhî eşiği 0–100 arasında olmalı."),
  minMemorization: field.int(0, 100, "Ezber eşiği 0–100 arasında olmalı."),
});

/** Gövde: { minAttendance, minOral, minMemorization }. */
export async function savePromotionSettings(ownerId: string, input: unknown): Promise<PromotionThresholds> {
  const value = parse(PromotionInput, input);
  await prisma.setting.upsert({
    where: { ownerId_key: { ownerId, key: PROMOTION_KEY } },
    create: { ownerId, key: PROMOTION_KEY, value: JSON.stringify(value) },
    update: { value: JSON.stringify(value) },
  });
  return value;
}

/**
 * Seviye geçiş listesi: aktif yılın başından bugüne (yıl bittiyse yıl sonuna) grubun öğrencileri, ölçütleri, öneri ve
 * etüt mesulünün kararı. Aktif yıl yoksa null.
 */
export async function promotionList(ownerId: string, classroomId: string, today: string) {
  const year = await activeAcademicYear(ownerId);
  if (!year) return null;
  const classroom = await getClassroom(ownerId, classroomId);
  const to = today < year.endsOn ? today : year.endsOn;
  const students = await listStudents(ownerId, { inClass: classroom.id }, "name");
  const ids = students.map((s) => s.id);
  const [summaryOf, thresholds, decisions] = await Promise.all([
    recordSummaries(ownerId, ids, year.startsOn, to, today),
    promotionSettings(ownerId),
    levelDecisions(ownerId, year.id, ids),
  ]);
  return {
    year: { id: year.id, year: year.year, startsOn: year.startsOn, endsOn: year.endsOn },
    classroom: { id: classroom.id, name: classroom.name },
    thresholds,
    students: students.map((st) => {
      const s = summaryOf(st.id);
      const metrics = { attendance: s.attendance.rate, oral: s.oral.average, memorization: s.memorization.rate };
      const d = decisions.get(st.id);
      return {
        id: st.id,
        name: `${st.firstName} ${st.lastName}`,
        studentNo: st.studentNo,
        // Ana grubu bu grup değilse (ek üye) karar ana grubunun listesinde verilir
        guest: st.classroomId !== classroom.id,
        metrics,
        ...promotionSuggestion(metrics, thresholds),
        decision: d?.decision ?? null,
        note: d?.note ?? "",
      };
    }),
  };
}
