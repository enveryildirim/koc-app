import { splitOutliers } from "@/shared/stats";
import { prisma } from "@/shared/db";
import { ymd } from "@/shared/date";
import { invalid, notFound } from "@/shared/errors";
import { classRosterOn, mainClassroomsByDate, studentNoMatcher } from "@/modules/enrollment/server";
import { gradeExam, LETTERS, maxScore, normNo, parseSections, resolveScoring, round2 } from "../domain";
import { getExam } from "./exams";
import { findCourse } from "@/modules/schedule/server";
import { parse } from "@/shared/validation";
import { ResultsInput } from "./schemas";

export type IncomingRow = { studentNo: string; booklet: string; answers: string };

/** OMR'den gelen [işaretli şık indeksleri] dizisini cevap dizisine çevirir. */
export function marksToAnswers(marks: number[][]) {
  return marks.map((m) => (m.length === 0 ? " " : m.length > 1 ? "*" : LETTERS[m[0]] ?? " ")).join("");
}

export function examResultData(exam: Awaited<ReturnType<typeof getExam>>, answers: string, booklet: string, source: string) {
  const grade = gradeExam(exam.secs, answers, booklet, exam.wrongPer, exam.scoringResolved);
  return { booklet, answers, stats: JSON.stringify(grade.stats), totalNet: grade.totalNet, score: grade.score, source };
}

/** Bir aktarımda en fazla satır (bir kurumun bir denemesi için fazlasıyla yeter; aşırı büyük isteği erken reddeder). */
const MAX_IMPORT_ROWS = 5000;

/**
 * Sonuç kaydı. İki biçim kabul edilir:
 *  - Optik tarama: { sheets: [{ studentNo, booklet, answers: number[][] }] }
 *  - TXT / elle:   { rows: [{ studentNo, booklet, answers: "ABC D*..." }], source: "TXT" | "MANUAL" }
 * Öğrenci numarasıyla eşleşmeyen satırlar `skipped`, kitapçık türü bu denemede olmayan satırlar `badBooklet` listesine düşer.
 * Tek kitapçıklı denemede kitapçık alanı yok sayılır (A).
 */
export async function importResults(ownerId: string, examId: string, input: unknown) {
  const body = parse(ResultsInput, input);
  let rows: IncomingRow[];
  let source: string;
  if (body.sheets) {
    rows = body.sheets.map((s) => ({ studentNo: s.studentNo, booklet: s.booklet, answers: marksToAnswers(s.answers ?? []) }));
    source = "OMR";
  } else {
    rows = (body.rows ?? []).map((r) => ({ studentNo: r.studentNo, booklet: r.booklet, answers: r.answers ?? "" }));
    source = body.source === "MANUAL" ? "MANUAL" : "TXT";
  }

  if (rows.length > MAX_IMPORT_ROWS) throw invalid(`Tek seferde en fazla ${MAX_IMPORT_ROWS} satır yüklenebilir.`);

  const studentIdOf = await studentNoMatcher(ownerId);
  return prisma.$transaction(async (tx) => {
    const exam = await getExam(ownerId, examId, tx);
    if (exam.purpose === "WORKSHEET") throw invalid("Çalışma kâğıdına deneme sonucu girilemez.");
    const total = exam.secs.reduce((s, x) => s + x.count, 0);
    let saved = 0;
    const skipped: string[] = [];
    const badBooklet: string[] = [];
    for (const r of rows) {
      const target = exam.targetStudent;
      const studentId = target ? (normNo(r.studentNo) === normNo(target.studentNo) ? target.id : undefined) : studentIdOf(r.studentNo);
      if (!studentId) {
        skipped.push(r.studentNo || "(boş)");
        continue;
      }
      const given = r.booklet.trim().toUpperCase();
      const booklet = exam.letters.length === 1 ? "A" : (exam.letters as string[]).includes(given) ? given : null;
      if (!booklet) {
        badBooklet.push(`${r.studentNo || "(boş)"} (${given || "boş"})`);
        continue;
      }
      const answers = r.answers.toUpperCase().padEnd(total, " ").slice(0, total);
      const data = examResultData(exam, answers, booklet, source);
      await tx.examResult.upsert({
        where: { examId_studentId: { examId: exam.id, studentId } },
        create: { examId: exam.id, studentId, ...data },
        update: data,
      });
      saved++;
    }
    return { saved, skipped, badBooklet };
  }, { timeout: 30_000 });
}

/** Denemedeki bir sonucu siler; sonuç bu denemeye / kuruma ait değilse notFound. */
export async function deleteResult(ownerId: string, examId: string, resultId: string) {
  const r = await prisma.examResult.findFirst({ where: { id: resultId, examId, exam: { ownerId } }, select: { id: true } });
  if (!r) throw notFound();
  await prisma.examResult.delete({ where: { id: resultId } });
}

/** Sıralı liste ve karneler için: sonuçlar + sıralamalar + sınıf/genel ortalamalar. Deneme yoksa / başka kurumunsa null. */
export async function examReport(ownerId: string, examId: string) {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, ownerId, personalization: null },
    include: { results: { include: { student: true } } },
  });
  if (!exam) return null;
  const secs = parseSections(exam.sections);
  const scoring = resolveScoring(exam.type, secs, exam.scoring);
  const day = ymd(exam.date);
  const classOn = await mainClassroomsByDate(ownerId, exam.results.map((r) => r.studentId), [day]);
  const rows = exam.results
    .map((r) => {
      const classroom = classOn(r.studentId, day);
      return {
        id: r.id,
        studentId: r.studentId,
        studentNo: r.student.studentNo,
        name: `${r.student.firstName} ${r.student.lastName}`,
        className: classroom?.name ?? (r.student.external ? "Kurum dışı" : "Sınıf bilinmiyor"),
        classId: classroom?.id ?? (r.student.external ? "_external" : "_"),
        booklet: r.booklet,
        answers: r.answers,
        source: r.source,
        stats: JSON.parse(r.stats) as { d: number; y: number; b: number; net: number }[],
        totalNet: r.totalNet,
        score: r.score,
        rank: 0,
        classRank: 0,
        percentile: 0,
      };
    })
    // Sıralama tahmini puana göre (eşitlikte net)
    .sort((a, b) => b.score - a.score || b.totalNet - a.totalNet);

  const same = (a: (typeof rows)[number], b: (typeof rows)[number]) => a.score === b.score && a.totalNet === b.totalNet;
  rows.forEach((r, i) => (r.rank = i > 0 && same(rows[i - 1], r) ? rows[i - 1].rank : i + 1));
  // Kurum içi yüzdelik dilim: öğrenci, kurumdaki öğrencilerin üst %kaçında
  rows.forEach((r) => (r.percentile = Math.max(1, Math.round((r.rank / rows.length) * 100))));
  const byClass = new Map<string, typeof rows>();
  for (const r of rows) byClass.set(r.classId, [...(byClass.get(r.classId) ?? []), r]);
  for (const list of byClass.values()) list.forEach((r, i) => (r.classRank = i > 0 && same(list[i - 1], r) ? list[i - 1].classRank : i + 1));

  const avg = (list: typeof rows) => ({
    n: list.length,
    sections: secs.map((_, si) => mean(list.map((r) => r.stats[si]?.net ?? 0))),
    sectionD: secs.map((_, si) => mean(list.map((r) => r.stats[si]?.d ?? 0))),
    total: mean(list.map((r) => r.totalNet)),
    score: mean(list.map((r) => r.score)),
  });
  // Uç değerler (toplam nete göre) her grubun kendi içinde ayrılır: sınıf satırı sınıfa, kurum geneli kuruma göre.
  // Sıra ve yüzdelik dilim değişmez; yalnızca ortalamalar için "ayrılmış" bir ikinci hesap tutulur.
  const summary = (list: typeof rows) => {
    const s = splitOutliers(list, (r) => r.totalNet);
    const pick = (x: typeof rows) => x.map((r) => ({ id: r.id, name: r.name, className: r.className, totalNet: r.totalNet }));
    return { ...avg(list), trimmed: s.fences ? avg(s.kept) : null, low: pick(s.low), high: pick(s.high), fences: s.fences };
  };
  const classAvg = new Map([...byClass.entries()].map(([k, list]) => [k, { name: list[0].className, size: list.length, ...summary(list) }]));
  return { exam, secs, scoring, maxScore: maxScore(secs, scoring), rows, general: summary(rows), classAvg };
}

export type ExamReport = NonNullable<Awaited<ReturnType<typeof examReport>>>;

/**
 * Denemeye girmeyenler: beklenen kurum içi öğrencilerden sonucu olmayanlar. `expected` beklenen katılımcı sayısıdır.
 * - Derse bağlı denemede beklenenler o dersin sınıfı / grubu (ek üyelikler dahil; ör. SEVİYE-2 grubu);
 *   `classroomId` verilirse bunlardan ana sınıfı o olanlar. `scope` = dersin sınıfının adı.
 * - Kurum denemesinde sınava en az bir öğrencisi giren sınıfların (ya da verilen sınıfın) öğrencileri; `scope` = null.
 */
export async function examAbsentees(ownerId: string, examId: string, classroomId?: string) {
  const exam = await getExam(ownerId, examId);
  const day = ymd(exam.date);
  const taken = await prisma.examResult.findMany({ where: { examId }, select: { studentId: true } });
  const takenIds = new Set(taken.map((r) => r.studentId));
  const classOn = await mainClassroomsByDate(ownerId, [...takenIds], [day]);
  const course = exam.courseId ? await findCourse(ownerId, exam.courseId) : null;
  const classIds = classroomId ? [classroomId] : [...new Set(taken.flatMap((r) => classOn(r.studentId, day)?.id ?? []))];
  const candidates = await classRosterOn(ownerId, course?.classroomId ? [course.classroomId] : classIds, day, !!course);
  const eligible = course && classroomId ? new Set((await classRosterOn(ownerId, [classroomId], day, false)).map((s) => s.id)) : null;
  const expected = candidates.filter((s) => !s.external && (!eligible || eligible.has(s.id)));
  return { expected: expected.length, missing: expected.filter((s) => !takenIds.has(s.id)), scope: course?.classroom.name ?? null };
}

/** Verilen denemelerin sonuçları, öğrenci ve deneme tarihindeki sınıfla. */
export async function examResults(ownerId: string, examIds: string[]) {
  const rows = await prisma.examResult.findMany({
    where: { examId: { in: examIds }, exam: { ownerId } },
    include: { student: true, exam: { select: { date: true } } },
  });
  const classOn = await mainClassroomsByDate(ownerId, rows.map((r) => r.studentId), rows.map((r) => ymd(r.exam.date)));
  return rows.map((r) => {
    const classroom = classOn(r.studentId, ymd(r.exam.date));
    return { ...r, student: { ...r.student, classroom, classroomId: classroom?.id ?? null } };
  });
}

/** Öğrencinin tüm deneme sonuçları (deneme bilgisiyle), deneme tarihine göre eskiden yeniye. Başka kurumun öğrencisi → []. */
export async function studentResults(ownerId: string, studentId: string) {
  return prisma.examResult.findMany({
    where: { studentId, exam: { ownerId } },
    include: { exam: true },
    orderBy: { exam: { date: "asc" } },
  });
}

/** Öğrencinin deneme tarihinde bilinen sınıfındaki net ortalaması ve sırası. */
export async function classStandings(ownerId: string, studentId: string, results: { examId: string; score: number }[]) {
  const peers = await examResults(ownerId, results.map((r) => r.examId));
  const byExam = new Map<string, typeof peers>();
  for (const peer of peers) {
    const group = byExam.get(peer.examId) ?? [];
    group.push(peer);
    byExam.set(peer.examId, group);
  }
  return new Map(results.map((r) => {
    const candidates = byExam.get(r.examId) ?? [];
    const classroomId = candidates.find((p) => p.studentId === studentId)?.student.classroomId;
    const list = classroomId ? candidates.filter((p) => p.student.classroomId === classroomId) : [];
    return [r.examId, {
      classAvg: list.length ? round2(list.reduce((s, p) => s + p.totalNet, 0) / list.length) : null,
      rank: list.length ? list.filter((p) => p.score > r.score).length + 1 : null,
      peers: list.length,
    }] as const;
  }));
}

const mean = (a: number[]) => (a.length ? Math.round((a.reduce((s, x) => s + x, 0) / a.length) * 100) / 100 : 0);
