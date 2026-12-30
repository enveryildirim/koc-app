import { activeAcademicYear, findAcademicTerm, getClassroom, levelDecisions, listAcademicTerms, listStudents } from "@/modules/enrollment/server";
import { parseSections, readStats, round2, totalQuestions } from "@/modules/exams";
import { institutionName, institutionProfile, type Actor } from "@/modules/identity/server";
import { coursesForTeacher, findCourse } from "@/modules/schedule/server";
import { prisma } from "@/shared/db";
import { endOfDay, startOfDay, ymd } from "@/shared/date";
import { forbidden, invalid, notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { creditOverview } from "./credits";
import { readinessOverview } from "./readiness";
import { schoolStandings } from "./school-records";
import { attendanceSummary, homeworkSummary } from "./summary";
import { evaluationFormConfig, termReportDesign, termReportSelection } from "./term-report-config";
import {
  CONDUCT_KEYS,
  EVALUATION_LIMITS,
  examSuccessPercent,
  groupInstitutionAverages,
  isConduct,
  memorizationSummary,
  normalizePromotion,
  parseExtras,
  parseRatings,
  percentAverage,
  promotionSuggestion,
  type Conduct,
  type PromotionThresholds,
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

export type TermCommentSource = { key: string; label: string; teacherName?: string; courseId?: string };

/**
 * Dönem / devre karnesi: sınıfın/grubun seçili dönemdeki tüm kayıtları (devam, ödev, şifâhî, tahriri/uygulama ve birim
 * ortalamaları, ortak denemeler, varsa AÖL ve okul kayıtları), değerlendirme formu dereceleri, ek alanlar, çoklu görüşler
 * ve karne tasarım ayarları. Dönem başka biriminse ya da sınıf bulunamazsa notFound.
 */
export async function termReport(ownerId: string, classroomId: string, termId: string, today: string) {
  const [term, classroom, profile, instName, design, form, selection] = await Promise.all([
    findAcademicTerm(ownerId, termId),
    getClassroom(ownerId, classroomId),
    institutionProfile(ownerId),
    institutionName(ownerId),
    termReportDesign(ownerId),
    evaluationFormConfig(ownerId),
    termReportSelection(ownerId, termId),
  ]);
  if (!term) throw notFound("Dönem bulunamadı.");
  const caps = profile.capabilities;
  const [students, classRow, classCourses] = await Promise.all([
    listStudents(ownerId, { inClass: classroom.id }, "name"),
    prisma.classroom.findFirst({ where: { id: classroom.id, ownerId }, select: { mentor: { select: { name: true } } } }),
    prisma.course.findMany({
      where: { ownerId, classroomId: classroom.id, archivedAt: null },
      select: { id: true, name: true, teacher: { select: { name: true } } },
      orderBy: { name: "asc" },
    }),
  ]);
  const ids = students.map((s) => s.id);
  const start = startOfDay(term.startsOn);
  const end = endOfDay(term.endsOn);

  const [
    summaryOf,
    notes,
    comments,
    examResults,
    writtenScores,
    allUnitWritten,
    homeworks,
    aolData,
    schoolData,
  ] = await Promise.all([
    recordSummaries(ownerId, ids, term.startsOn, term.endsOn, today),
    prisma.termReportNote.findMany({
      where: { ownerId, termId: term.id, studentId: { in: ids } },
      select: { studentId: true, conduct: true, comment: true, ratings: true, extras: true },
    }),
    prisma.termReportComment.findMany({
      where: { ownerId, termId: term.id, studentId: { in: ids } },
      select: { studentId: true, sourceKey: true, label: true, authorName: true, teacherId: true, courseId: true, body: true },
      orderBy: { updatedAt: "asc" },
    }),
    caps.commonExams && ids.length
      ? prisma.examResult.findMany({
        where: { studentId: { in: ids }, exam: { ownerId, targetStudentId: null, purpose: "EXAM", date: { gte: start, lte: end } } },
        select: {
          studentId: true, examId: true, stats: true, totalNet: true, score: true,
          exam: { select: { id: true, name: true, type: true, date: true, sections: true } },
        },
        orderBy: { exam: { date: "asc" } },
      })
      : Promise.resolve([]),
    caps.assessments && ids.length
      ? prisma.assessmentScore.findMany({
        where: { studentId: { in: ids }, assessment: { ownerId, date: { gte: term.startsOn, lte: term.endsOn }, type: { in: ["WRITTEN", "PRACTICE"] } } },
        select: {
          studentId: true, percent: true, absent: true,
          assessment: { select: { id: true, date: true, title: true, type: true, course: { select: { name: true } } } },
        },
        orderBy: [{ assessment: { date: "asc" } }, { assessment: { createdAt: "asc" } }],
      })
      : Promise.resolve([]),
    caps.assessments
      ? prisma.assessmentScore.findMany({
        where: { assessment: { ownerId, date: { gte: term.startsOn, lte: term.endsOn }, type: { in: ["WRITTEN", "PRACTICE"] } } },
        select: { percent: true, absent: true, assessment: { select: { title: true } } },
      })
      : Promise.resolve([]),
    caps.homework && ids.length
      ? prisma.homeworkStatus.findMany({
        where: { studentId: { in: ids }, homework: { ownerId, kind: { not: "MEMORIZATION" }, dueDate: { gte: start, lte: end } } },
        select: { studentId: true, status: true },
      })
      : Promise.resolve([]),
    (caps.readiness || caps.periodCourses) && ids.length
      ? Promise.all([readinessOverview(ownerId), creditOverview(ownerId, ids)]).then(([r, c]) => ({ r, c }))
      : Promise.resolve(null),
    caps.schoolRecords && ids.length
      ? schoolStandings(ownerId, ids)
      : Promise.resolve(null),
  ]);

  // Birim ortalamaları (aynı başlık altındaki tüm birim içi WRITTEN/PRACTICE değerlendirmeleri)
  const instAgg = groupInstitutionAverages(allUnitWritten.map((w) => ({ title: w.assessment.title, percent: w.percent, absent: w.absent })));
  const selectedTitles = selection.assessmentTitles;
  const selectedTitleKeys = selectedTitles === null ? null : new Set(selectedTitles.map((t) => t.trim()));
  const selectedInstAverages = Object.entries(instAgg.byTitle)
    .filter(([title, avg]) => avg !== null && (selectedTitleKeys === null || selectedTitleKeys.has(title)))
    .map(([, avg]) => avg as number);
  const overallInstitutionAvg = selectedInstAverages.length
    ? Math.round((selectedInstAverages.reduce((a, b) => a + b, 0) / selectedInstAverages.length) * 10) / 10
    : instAgg.overall;

  // Dönemdeki kullanılabilir ortak denemeler
  const examMap = new Map<string, { id: string; name: string; type: string; date: string }>();
  for (const er of examResults) {
    if (!examMap.has(er.examId)) {
      examMap.set(er.examId, { id: er.exam.id, name: er.exam.name, type: er.exam.type, date: ymd(er.exam.date) });
    }
  }
  const availableExams = [...examMap.values()].sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, "tr"));

  // Dönemdeki kullanılabilir yazılı / uygulama başlıkları
  const titleMap = new Map<string, { title: string; type: string; courseName: string }>();
  for (const ws of writtenScores) {
    const t = ws.assessment.title.trim();
    if (!t || titleMap.has(t)) continue;
    titleMap.set(t, { title: t, type: ws.assessment.type, courseName: ws.assessment.course.name });
  }
  const availableAssessmentTitles = [...titleMap.values()];

  // Görüş kaynakları: Etüt Mesulü, Yönetici, sınıf dersleri ve varsa kayıtlı özel kaynaklar
  const sourceMap = new Map<string, TermCommentSource>();
  sourceMap.set("mentor", { key: "mentor", label: "Etüt Mesulü Görüşü", teacherName: classRow?.mentor?.name });
  sourceMap.set("manager", { key: "manager", label: "Yönetici Görüşü" });
  const sortedCourses = [...classCourses].sort((a, b) => a.name.localeCompare(b.name, "tr"));
  for (const c of sortedCourses) {
    sourceMap.set(`course:${c.id}`, {
      key: `course:${c.id}`,
      label: `${c.name} Öğretmeni Görüşü`,
      teacherName: c.teacher?.name,
      courseId: c.id,
    });
  }
  for (const cm of comments) {
    if (!sourceMap.has(cm.sourceKey)) {
      sourceMap.set(cm.sourceKey, { key: cm.sourceKey, label: cm.label, teacherName: cm.authorName || undefined, courseId: cm.courseId ?? undefined });
    }
  }
  const commentSources = [...sourceMap.values()];

  const noteOf = new Map(notes.map((n) => [n.studentId, n]));
  const commentsOf = new Map<string, typeof comments>();
  for (const cm of comments) {
    const list = commentsOf.get(cm.studentId);
    if (list) list.push(cm);
    else commentsOf.set(cm.studentId, [cm]);
  }
  const groupBy = <T,>(rows: T[], key: (r: T) => string) => {
    const m = new Map<string, T[]>();
    for (const r of rows) {
      const k = key(r);
      const list = m.get(k);
      if (list) list.push(r);
      else m.set(k, [r]);
    }
    return m;
  };
  const examsOf = groupBy(examResults, (er) => er.studentId);
  const writtenOf = groupBy(writtenScores, (ws) => ws.studentId);
  const homeworkOf = groupBy(homeworks, (hw) => hw.studentId);

  const classDefaults = selection.classExtras[classroom.id] ?? {};
  const commentsBySource: Record<string, number> = {};
  for (const s of commentSources) commentsBySource[s.key] = 0;

  let ratedStudents = 0;
  const studentRows = students.map((st) => {
    const note = noteOf.get(st.id);
    const ratings = parseRatings(note?.ratings);
    const studentExtras = parseExtras(note?.extras);
    const hasRating = form.criteria.length > 0
      ? form.criteria.some((c) => c.id in ratings)
      : !!note?.conduct;
    if (hasRating) ratedStudents++;

    const resolvedExtras = form.extraFields
      .map((f) => ({ id: f.id, label: f.label, value: (studentExtras[f.id] ?? (f.scope === "class" ? classDefaults[f.id] : "") ?? "").trim() }))
      .filter((f) => f.value.length > 0);

    // Çoklu görüşler (eski TermReportNote.comment dolu ve "mentor" kaydı yoksa geriye dönük uyumlu dahil et)
    const stComments = (commentsOf.get(st.id) ?? []).filter((c) => c.body.trim().length > 0).map((c) => ({
      sourceKey: c.sourceKey,
      label: sourceMap.get(c.sourceKey)?.label ?? c.label,
      authorName: c.authorName,
      teacherId: c.teacherId,
      courseId: c.courseId,
      body: c.body,
    }));
    const legacyComment = (note?.comment ?? "").trim();
    if (legacyComment && !stComments.some((c) => c.sourceKey === "mentor")) {
      stComments.unshift({
        sourceKey: "mentor",
        label: sourceMap.get("mentor")?.label ?? "Etüt Mesulü Görüşü",
        authorName: classRow?.mentor?.name ?? "",
        teacherId: null,
        courseId: null,
        body: legacyComment,
      });
    }
    for (const c of stComments) {
      commentsBySource[c.sourceKey] = (commentsBySource[c.sourceKey] ?? 0) + 1;
    }

    const stExams = (examsOf.get(st.id) ?? []).map((er) => {
      const secs = parseSections(er.exam.sections);
      const stats = readStats(er.stats);
      const maxNet = totalQuestions(secs);
      const d = stats.reduce((a, x) => a + (x?.d ?? 0), 0);
      const y = stats.reduce((a, x) => a + (x?.y ?? 0), 0);
      const b = stats.reduce((a, x) => a + (x?.b ?? 0), 0);
      return {
        examId: er.examId,
        name: er.exam.name,
        type: er.exam.type,
        date: ymd(er.exam.date),
        d,
        y,
        b,
        net: round2(er.totalNet),
        maxNet,
        successPct: examSuccessPercent(er.totalNet, maxNet),
        score: round2(er.score),
      };
    });

    const stWrittenAll = (writtenOf.get(st.id) ?? []).map((ws) => ({
      id: ws.assessment.id,
      date: ws.assessment.date,
      title: ws.assessment.title,
      type: ws.assessment.type,
      course: ws.assessment.course.name,
      percent: ws.percent,
      absent: ws.absent,
      institutionAvg: instAgg.byTitle[ws.assessment.title.trim()] ?? null,
    }));
    const stWrittenSelected = selectedTitleKeys === null
      ? stWrittenAll
      : stWrittenAll.filter((w) => selectedTitleKeys.has(w.title.trim()));

    const aolStudent = aolData?.r.students.find((s) => s.id === st.id);
    const aolCredit = aolData?.c.students.find((s) => s.id === st.id)?.summary ?? null;
    const schoolStanding = schoolData?.standings.get(st.id) ?? null;

    return {
      id: st.id,
      name: `${st.firstName} ${st.lastName}`,
      studentNo: st.studentNo,
      ...summaryOf(st.id),
      conduct: note?.conduct ?? "",
      comment: note?.comment ?? "",
      ratings,
      studentExtras,
      extras: resolvedExtras,
      comments: stComments,
      exams: stExams,
      writtenItems: stWrittenAll,
      writtenSelectedAvg: percentAverage(stWrittenSelected),
      homework: homeworkSummary(homeworkOf.get(st.id) ?? []),
      aol: aolStudent ? {
        courses: aolStudent.courses.map((c) => ({ code: c.code, name: c.name, status: c.status, score: c.score, official: c.official })),
        credit: aolCredit && aolCredit.prior !== null ? { total: aolCredit.total, required: aolCredit.required, remaining: aolCredit.remaining } : null,
      } : null,
      school: schoolStanding && schoolData ? {
        terms: schoolData.terms.map((t) => t.name),
        subjects: schoolStanding.subjects.map((x) => ({ name: x.name, terms: x.terms, year: x.year })),
        absence: schoolStanding.absence,
        limits: schoolData.limits,
      } : null,
    };
  });

  return {
    institution: instName,
    term: { id: term.id, name: term.name, startsOn: term.startsOn, endsOn: term.endsOn },
    classroom: { id: classroom.id, name: classroom.name, mentorName: classRow?.mentor?.name ?? "" },
    design,
    form,
    selection,
    capabilities: {
      commonExams: caps.commonExams,
      periodCourses: caps.periodCourses,
      readiness: caps.readiness,
      credits: caps.credits,
      assessments: caps.assessments,
      schoolRecords: caps.schoolRecords,
      attendance: caps.attendance,
      homework: caps.homework,
      memorization: caps.memorization,
    },
    available: {
      exams: availableExams,
      assessmentTitles: availableAssessmentTitles,
      commentSources,
    },
    completion: {
      totalStudents: students.length,
      ratedStudents,
      commentsBySource,
    },
    institutionAverages: {
      byTitle: instAgg.byTitle,
      overall: overallInstitutionAvg,
    },
    students: studentRows,
  };
}
export type TermReport = Awaited<ReturnType<typeof termReport>>;

const SafeKey = z.string().trim().regex(/^[A-Za-z0-9_-]{1,48}$/, "Geçersiz alan anahtarı.");
const RatingValue = z.enum(CONDUCT_KEYS, "Geçersiz derece.");

const NoteInput = z.object({
  termId: field.id("Dönem seçin."),
  studentId: field.id("Öğrenci seçin."),
  conduct: z.enum(["", ...CONDUCT_KEYS], "Geçersiz adab notu.").nullish(),
  comment: z.string().trim().max(EVALUATION_LIMITS.maxComment, `Görüş en çok ${EVALUATION_LIMITS.maxComment} karakter olabilir.`).nullish(),
  ratings: z.record(SafeKey, z.union([RatingValue, z.literal("")])).optional(),
  extras: z.record(SafeKey, z.string().trim().max(500)).optional(),
});

/**
 * Adab notu, eski görüş, çok maddeli değerlendirme dereceleri ve öğrenciye özel ek alanları yazar.
 * Gönderilmeyen alanlar mevcut kayıttan korunur; tüm alanlar boşsa kayıt silinir.
 */
export async function saveTermReportNote(ownerId: string, input: unknown) {
  const b = parse(NoteInput, input);
  const [term, student] = await Promise.all([
    findAcademicTerm(ownerId, b.termId),
    prisma.student.findFirst({ where: { id: b.studentId, ownerId }, select: { id: true } }),
  ]);
  if (!term) throw notFound("Dönem bulunamadı.");
  if (!student) throw notFound("Öğrenci bulunamadı.");
  const where = { termId_studentId: { termId: term.id, studentId: student.id } };
  const existing = await prisma.termReportNote.findUnique({ where, select: { conduct: true, comment: true, ratings: true, extras: true } });

  const conduct = b.conduct === undefined ? (existing?.conduct ?? "") : (b.conduct ?? "");
  const comment = b.comment === undefined ? (existing?.comment ?? "") : (b.comment ?? "");
  const nextRatings: Record<string, Conduct> = parseRatings(existing?.ratings);
  if (b.ratings) {
    for (const [k, v] of Object.entries(b.ratings)) {
      if (isConduct(v)) nextRatings[k] = v;
      else delete nextRatings[k];
    }
  }
  const nextExtras: Record<string, string> = parseExtras(existing?.extras);
  if (b.extras) {
    for (const [k, v] of Object.entries(b.extras)) {
      if (v) nextExtras[k] = v;
      else delete nextExtras[k];
    }
  }

  const empty = !conduct && !comment && Object.keys(nextRatings).length === 0 && Object.keys(nextExtras).length === 0;
  if (empty) {
    await prisma.termReportNote.deleteMany({ where: { termId: term.id, studentId: student.id } });
    return { saved: true };
  }
  const data = { conduct, comment, ratings: JSON.stringify(nextRatings), extras: JSON.stringify(nextExtras) };
  await prisma.termReportNote.upsert({ where, create: { ownerId, termId: term.id, studentId: student.id, ...data }, update: data });
  return { saved: true };
}

const BulkRatingsInput = z.object({
  termId: field.id("Dönem seçin."),
  classroomId: field.id("Sınıf seçin."),
  updates: z.array(z.object({
    studentId: field.id("Öğrenci seçin."),
    ratings: z.record(SafeKey, z.union([RatingValue, z.literal("")])),
  })).min(1, "Güncellenecek öğrenci yok.").max(500),
});

/** Sınıftaki öğrencilerin değerlendirme derecelerini topluca günceller (sütun toplu doldurma vb.). */
export async function bulkSaveRatings(ownerId: string, input: unknown) {
  const b = parse(BulkRatingsInput, input);
  const [term, classroom] = await Promise.all([
    findAcademicTerm(ownerId, b.termId),
    getClassroom(ownerId, b.classroomId),
  ]);
  if (!term) throw notFound("Dönem bulunamadı.");
  const roster = await listStudents(ownerId, { inClass: classroom.id }, "name");
  const validIds = new Set(roster.map((s) => s.id));
  const ids = b.updates.map((u) => u.studentId);
  if (ids.some((id) => !validIds.has(id))) throw notFound("Öğrenci bu sınıfta bulunamadı.");

  const existing = await prisma.termReportNote.findMany({
    where: { ownerId, termId: term.id, studentId: { in: ids } },
    select: { studentId: true, conduct: true, comment: true, ratings: true, extras: true },
  });
  const byId = new Map(existing.map((e) => [e.studentId, e]));

  await prisma.$transaction(async (tx) => {
    for (const u of b.updates) {
      const prev = byId.get(u.studentId);
      const nextRatings = parseRatings(prev?.ratings);
      for (const [k, v] of Object.entries(u.ratings)) {
        if (isConduct(v)) nextRatings[k] = v;
        else delete nextRatings[k];
      }
      const conduct = prev?.conduct ?? "";
      const comment = prev?.comment ?? "";
      const extras = prev?.extras ?? "{}";
      const empty = !conduct && !comment && Object.keys(nextRatings).length === 0 && Object.keys(parseExtras(extras)).length === 0;
      if (empty) {
        await tx.termReportNote.deleteMany({ where: { termId: term.id, studentId: u.studentId } });
      } else {
        const where = { termId_studentId: { termId: term.id, studentId: u.studentId } };
        const data = { conduct, comment, ratings: JSON.stringify(nextRatings), extras };
        await tx.termReportNote.upsert({ where, create: { ownerId, termId: term.id, studentId: u.studentId, ...data }, update: { ratings: data.ratings } });
      }
    }
  });
  return { saved: b.updates.length };
}

const CommentInput = z.object({
  termId: field.id("Dönem seçin."),
  studentId: field.id("Öğrenci seçin."),
  sourceKey: z.string().trim().regex(/^(mentor|manager|course:[A-Za-z0-9_-]{1,64}|custom:[A-Za-z0-9_-]{1,40})$/, "Geçersiz görüş kaynağı."),
  label: field.optText(80),
  body: z.string().trim().max(EVALUATION_LIMITS.maxComment, `Görüş en çok ${EVALUATION_LIMITS.maxComment} karakter olabilir.`),
});

/**
 * Dönem karnesi çoklu görüşü kaydeder. Boş gövde ilgili kaydı siler.
 * Öğretmen (TEACHER) yalnızca kendi dersinin (`course:<courseId>`) öğrencisine yazabilir.
 */
export async function saveTermComment(actor: Actor, input: unknown) {
  const b = parse(CommentInput, input);
  const ownerId = actor.ownerId;
  const [term, student] = await Promise.all([
    findAcademicTerm(ownerId, b.termId),
    prisma.student.findFirst({ where: { id: b.studentId, ownerId }, select: { id: true } }),
  ]);
  if (!term) throw notFound("Dönem bulunamadı.");
  if (!student) throw notFound("Öğrenci bulunamadı.");

  let courseId: string | null = null;
  let defaultLabel = b.sourceKey === "mentor" ? "Etüt Mesulü Görüşü" : b.sourceKey === "manager" ? "Yönetici Görüşü" : "Görüş";
  if (b.sourceKey.startsWith("course:")) {
    courseId = b.sourceKey.slice("course:".length);
    const course = await findCourse(ownerId, courseId);
    if (!course) throw notFound("Ders bulunamadı.");
    defaultLabel = `${course.name} Öğretmeni Görüşü`;
    if (actor.role === "TEACHER") {
      const myCourses = await coursesForTeacher(ownerId, actor.teacherId);
      if (!myCourses.some((c) => c.id === courseId)) throw forbidden("Yalnızca kendi dersiniz için görüş yazabilirsiniz.");
      const roster = await listStudents(ownerId, { inClass: course.classroomId }, "name");
      if (!roster.some((s) => s.id === student.id)) throw forbidden("Bu öğrenci bu dersin sınıfında değil.");
    }
  } else if (actor.role === "TEACHER") {
    throw forbidden("Öğretmen yalnızca kendi dersinin görüşünü yazabilir.");
  } else if (b.sourceKey.startsWith("custom:") && !b.label) {
    throw invalid("Özel görüş başlığı gerekli.");
  }

  const label = b.label || defaultLabel;
  const teacher = actor.teacherId
    ? await prisma.teacher.findFirst({ where: { id: actor.teacherId, ownerId }, select: { name: true } })
    : null;
  const where = { termId_studentId_sourceKey: { termId: term.id, studentId: student.id, sourceKey: b.sourceKey } };
  if (!b.body) {
    await prisma.termReportComment.deleteMany({ where: { termId: term.id, studentId: student.id, sourceKey: b.sourceKey } });
    return { saved: true, deleted: true };
  }
  const data = { label, authorName: teacher?.name ?? "", teacherId: actor.teacherId, courseId, body: b.body };
  await prisma.termReportComment.upsert({ where, create: { ownerId, termId: term.id, studentId: student.id, sourceKey: b.sourceKey, ...data }, update: data });
  return { saved: true, deleted: false };
}

/** Öğretmenin `/ogretmen/kanaat` ekranı: dönemler, dersler, seçili dersin öğrencileri, dersteki notları ve mevcut görüşü. */
export async function teacherTermComments(ownerId: string, teacherId: string, requestedTermId?: string, requestedCourseId?: string) {
  const [year, courses] = await Promise.all([activeAcademicYear(ownerId), coursesForTeacher(ownerId, teacherId)]);
  const terms = year ? await listAcademicTerms(ownerId, year.id) : [];
  if (!terms.length || !courses.length) {
    return { terms, courses: courses.map((c) => ({ id: c.id, name: c.name, classroomId: c.classroomId, classroomName: c.classroomName })), term: null, course: null, students: [] };
  }
  const today = ymd();
  const term = terms.find((t) => t.id === requestedTermId)
    ?? terms.find((t) => t.startsOn <= today && today <= t.endsOn)
    ?? [...terms].reverse().find((t) => t.startsOn <= today)
    ?? terms[0];
  const course = courses.find((c) => c.id === requestedCourseId) ?? courses[0];
  const sourceKey = `course:${course.id}`;
  const students = await listStudents(ownerId, { inClass: course.classroomId }, "name");
  const ids = students.map((s) => s.id);
  const [comments, scores] = ids.length ? await Promise.all([
    prisma.termReportComment.findMany({
      where: { ownerId, termId: term.id, sourceKey, studentId: { in: ids } },
      select: { studentId: true, body: true },
    }),
    prisma.assessmentScore.findMany({
      where: { studentId: { in: ids }, assessment: { ownerId, courseId: course.id, date: { gte: term.startsOn, lte: term.endsOn } } },
      select: { studentId: true, percent: true, absent: true, assessment: { select: { title: true, type: true } } },
      orderBy: { assessment: { date: "asc" } },
    }),
  ]) : [[], []];
  const commentOf = new Map(comments.map((c) => [c.studentId, c.body]));
  return {
    terms: terms.map((t) => ({ id: t.id, name: t.name, startsOn: t.startsOn, endsOn: t.endsOn })),
    courses: courses.map((c) => ({ id: c.id, name: c.name, classroomId: c.classroomId, classroomName: c.classroomName })),
    term: { id: term.id, name: term.name, startsOn: term.startsOn, endsOn: term.endsOn },
    course: { id: course.id, name: course.name, classroomId: course.classroomId, classroomName: course.classroomName },
    sourceKey,
    students: students.map((st) => ({
      id: st.id,
      name: `${st.firstName} ${st.lastName}`,
      studentNo: st.studentNo,
      scores: scores.filter((s) => s.studentId === st.id).map((s) => ({ title: s.assessment.title, type: s.assessment.type, percent: s.percent, absent: s.absent })),
      comment: commentOf.get(st.id) ?? "",
    })),
  };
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
