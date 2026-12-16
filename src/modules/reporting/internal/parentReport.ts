/**
 * Veli karnesi: bir öğrencinin seçilen dönemdeki deneme, ödev ve devam özeti;
 * paylaşım linkleri (parentTokenHash/parentTokenSealed/parentSharedAt/parentViewedAt) ve öğretmen görüşü (parentNote).
 * Student tablosunun yalnızca bu veli alanlarını reporting yazar. Bağlantı anahtarı düz metin saklanmaz (shared/secret-token).
 */
import { issueSecretToken, openToken, sealToken, tokenHash, usedWithin } from "@/shared/secret-token";
import type { Student, Classroom } from "@prisma/client";
import { prisma } from "@/shared/db";
import { notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { parseSections, round2 } from "@/modules/exams";
import { periodExamResultsForStudents } from "@/modules/exams/server";
import { listStudents, mainClassroomsByDate, type StudentFilter } from "@/modules/enrollment/server";
import { classTopicsForPeriod, nextOfficialExam, upcomingForStudent } from "@/modules/planning/server";
import { hasCapability } from "@/modules/identity/server";
import { creditOverview } from "./credits";
import { readinessOverview } from "./readiness";
import { schoolStandings } from "./school-records";
import { endOfDay, startOfDay, ymd } from "@/shared/date";
import { attendanceSummary, homeworkSummary } from "./summary";

/** Veli bağlantısı 180 gün açılmazsa (paylaşımdan ya da velinin son açışından bu yana) geçersiz olur; yeniden paylaşılır. */
export const PARENT_LINK_IDLE_DAYS = 180;

type ParentLinkFields = { parentTokenSealed: string | null; parentSharedAt: Date | null; parentViewedAt: Date | null };

const parentLinkActive = (s: Pick<ParentLinkFields, "parentSharedAt" | "parentViewedAt">, now = Date.now()) => {
  const last = [s.parentSharedAt, s.parentViewedAt].filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0];
  return usedWithin(last, PARENT_LINK_IDLE_DAYS, now);
};

/** Panelde gösterilecek veli bağlantısı anahtarı: yoksa, süresi dolmuşsa ya da şifreli kopya açılamıyorsa null. */
export function parentLinkToken(s: ParentLinkFields) {
  return s.parentTokenSealed && parentLinkActive(s) ? openToken(s.parentTokenSealed) : null;
}

const ParentLinksInput = z.object({
  action: z.enum(["share", "renew", "revoke"], "Geçersiz istek."),
  studentIds: z.array(z.string(), "Geçersiz istek.").max(2000, "Geçersiz istek."),
});

const ParentNoteInput = z.object({ studentId: field.id("Öğrenci seçin."), note: field.optText(2000) });

type StudentWithClass = Student & { classroom: Classroom | null };

/** Bir öğrencinin karnesi için toplu yüklenmiş veriler (öğrenci başına sorgu atılmasın). */
type Loaded = Awaited<ReturnType<typeof loadPeriod>>;

/**
 * Öğrencilerin dönem verisi tek seferde: sonuçlar, ödevler, devam, sözlü / yazılı ve yaklaşanlar için girdikleri deneme türleri.
 * Sınıf içi karşılaştırma için dönemdeki denemelerin bütün sonuçları (öğrencinin sınıfıyla) bir kez okunur.
 */
async function loadPeriod(ownerId: string, students: StudentWithClass[], from: string, to: string) {
  const ids = students.map((s) => s.id);
  const start = startOfDay(from);
  const end = endOfDay(to);
  const [institution, results, homeworks, attendance, assessScores, taken, periodExams] = await Promise.all([
    prisma.institution.findUniqueOrThrow({ where: { id: ownerId }, select: { name: true } }),
    prisma.examResult.findMany({
      where: { studentId: { in: ids }, exam: { date: { gte: start, lte: end } } },
      include: { exam: true },
      orderBy: { exam: { date: "asc" } },
    }),
    prisma.homeworkStatus.findMany({
      where: { studentId: { in: ids }, homework: { dueDate: { gte: start, lte: end } } },
      include: { homework: true },
      orderBy: { homework: { dueDate: "desc" } },
    }),
    prisma.attendance.findMany({
      where: { studentId: { in: ids }, session: { date: { gte: from, lte: to } } },
      include: { session: { include: { teacher: true } } },
    }),
    prisma.assessmentScore.findMany({
      where: { studentId: { in: ids }, assessment: { date: { gte: from, lte: to } } },
      include: { assessment: { select: { date: true, title: true, type: true, course: { select: { name: true } } } } },
      orderBy: { assessment: { date: "desc" } },
    }),
    prisma.examResult.findMany({ where: { studentId: { in: ids }, exam: { targetStudentId: null } }, select: { studentId: true, examId: true, exam: { select: { type: true } } } }),
    periodExamResultsForStudents(ownerId, ids, start, end),
  ]);
  const examIds = [...new Set(results.filter((r) => !r.exam.targetStudentId).map((r) => r.examId))];
  const peers = examIds.length
    ? await prisma.examResult.findMany({ where: { examId: { in: examIds } }, select: { examId: true, totalNet: true, stats: true, studentId: true } })
    : [];
  return { institution: institution.name, results, homeworks, attendance, assessScores, taken, peers, periodExams };
}

const groupBy = <T, K>(rows: T[], key: (r: T) => K) => {
  const m = new Map<K, T[]>();
  for (const r of rows) {
    const list = m.get(key(r));
    if (list) list.push(r);
    else m.set(key(r), [r]);
  }
  return m;
};

/** Öğrencilerin dönem karneleri (verilen sırayla). Yaklaşanlar ve işlenen konular sınıf başına bir kez hesaplanır. */
/** Karnenin türe bağlı seçenekleri (app/kurum/_turler deneyiminden gelir). `schoolRisk`: okul bölümünde kalma/sorumluluk riski. */
export type ParentReportOptions = { schoolRisk?: boolean };

async function buildParentReports(ownerId: string, students: StudentWithClass[], from: string, to: string, options: ParentReportOptions = {}) {
  if (!students.length) return [];
  const d: Loaded = await loadPeriod(ownerId, students, from, to);
  const resultsOf = groupBy(d.results, (r) => r.studentId);
  const homeworksOf = groupBy(d.homeworks, (h) => h.studentId);
  const attendanceOf = groupBy(d.attendance, (a) => a.studentId);
  const scoresOf = groupBy(d.assessScores, (s) => s.studentId);
  const takenOf = groupBy(d.taken, (t) => t.studentId);
  const peersOfExam = groupBy(d.peers, (p) => p.examId);
  const today = ymd();
  const classOn = await mainClassroomsByDate(ownerId, [...students.map((s) => s.id), ...d.peers.map((r) => r.studentId)],
    [...d.results.map((r) => ymd(r.exam.date)), to]);

  // Sınıf içi karşılaştırma (sınıfsız öğrencide kurum geneli): (deneme, sınıf) başına bir kez
  const peerCache = new Map<string, { totalNet: number; stats: { net: number }[] }[]>();
  const peersFor = (examId: string, classroomId: string | null, day: string) => {
    const k = `${examId}|${classroomId ?? ""}`;
    let v = peerCache.get(k);
    if (!v) {
      const all = peersOfExam.get(examId) ?? [];
      v = (classroomId ? all.filter((p) => classOn(p.studentId, day)?.id === classroomId) : []).map((p) => ({ totalNet: p.totalNet, stats: JSON.parse(p.stats) as { net: number }[] }));
      peerCache.set(k, v);
    }
    return v;
  };
  const memo = <T>(cache: Map<string, Promise<T>>, k: string, fn: () => Promise<T>) => {
    let v = cache.get(k);
    if (!v) cache.set(k, (v = fn()));
    return v;
  };
  const upcomingCache = new Map<string, ReturnType<typeof upcomingForStudent>>();
  const [preparation, school] = await Promise.all([
    openHighSchoolData(ownerId, students.map((s) => s.id), today),
    schoolData(ownerId, students.map((s) => s.id), !!options.schoolRisk),
  ]);
  const topicsCache = new Map<string, ReturnType<typeof classTopicsForPeriod>>();

  return Promise.all(
    students.map(async (student) => {
      /* ------------------------------- Denemeler ------------------------------- */
      const exams = (resultsOf.get(student.id) ?? []).map((r) => {
        const secs = parseSections(r.exam.sections);
        const stats = JSON.parse(r.stats) as { d: number; y: number; b: number; net: number }[];
        const day = ymd(r.exam.date);
        const peers = peersFor(r.examId, classOn(student.id, day)?.id ?? null, day);
        const better = peers.filter((p) => p.totalNet > r.totalNet).length;
        return {
          id: r.id,
          examId: r.examId,
          name: r.exam.name,
          type: r.exam.type,
          individual: !!r.exam.targetStudentId,
          date: r.exam.date,
          sections: secs.map((s, i) => ({
            name: s.name,
            count: s.count,
            ...stats[i],
            classAvg: peers.length ? round2(peers.reduce((a, p) => a + (p.stats[i]?.net ?? 0), 0) / peers.length) : null,
          })),
          totalNet: r.totalNet,
          score: r.score,
          maxNet: secs.reduce((a, s) => a + s.count, 0),
          classAvg: peers.length ? round2(peers.reduce((a, p) => a + p.totalNet, 0) / peers.length) : null,
          rank: peers.length ? better + 1 : null,
          peers: peers.length,
        };
      });

      const homeworks = homeworksOf.get(student.id) ?? [];
      const attendance = attendanceOf.get(student.id) ?? [];
      const absences = attendance
        .filter((a) => a.status !== "PRESENT")
        .sort((a, b) => b.session.date.localeCompare(a.session.date) || b.session.startTime.localeCompare(a.session.startTime));
      const assessScores = scoresOf.get(student.id) ?? [];

      /* ------------------------------- Yaklaşanlar ------------------------------ */
      // Denemelerin sınıfı yok: yalnızca öğrencinin daha önce girdiği türdeki denemeler gösterilir.
      const seen = new Set<string>();
      const types: string[] = [];
      for (const t of takenOf.get(student.id) ?? []) {
        if (seen.has(t.examId)) continue;
        seen.add(t.examId);
        types.push(t.exam.type);
      }
      const typeList = [...new Set(types)];
      const periodClass = classOn(student.id, to);
      const classroomId = periodClass?.id;
      const [upcoming, topics] = await Promise.all([
        memo(upcomingCache, `${student.classroomId ?? ""}|${typeList.join(",")}`, () => upcomingForStudent(ownerId, student.classroomId, typeList, today)),
        /* ------------------------- Sınıfta işlenen konular ------------------------ */
        classroomId ? memo(topicsCache, classroomId, () => classTopicsForPeriod(ownerId, classroomId, from, to)) : Promise.resolve([]),
      ]);

      return {
        institution: d.institution,
        upcoming,
        topics,
        student: {
          id: student.id,
          name: `${student.firstName} ${student.lastName}`,
          studentNo: student.studentNo,
          className: periodClass?.name ?? (student.external ? "Kurum dışı" : "Sınıf bilgisi yok"),
          parentName: student.parentName,
          note: student.parentNote,
        },
        period: { from, to },
        exams,
        /** Örgün lise ve ortaokul: okul notları (yıl sonu ortalaması), okul devamsızlığı ve risk (yetenek kapalıysa null). */
        school: school ? school.of(student.id) : null,
        /** Açık lise: sınava hazırlık, resmî sınava kalan gün, resmî sonuçlar ve kredi (yetenek kapalıysa null). */
        preparation: preparation ? {
          exam: preparation.exam,
          courses: preparation.courses.get(student.id) ?? [],
          credit: preparation.credits.get(student.id) ?? null,
        } : null,
        /** Dönem (AÖL) denemeleri: ders puanları ayrı tutulur, sınıf karşılaştırması yapılmaz. */
        periodExams: d.periodExams.get(student.id) ?? [],
        assessments: assessScores.map((s) => ({
          id: s.id, date: s.assessment.date, title: s.assessment.title, type: s.assessment.type,
          course: s.assessment.course.name, percent: s.percent, absent: s.absent, note: s.note,
        })),
        homework: {
          ...homeworkSummary(homeworks),
          list: homeworks.map((h) => ({ id: h.id, title: h.homework.title, subject: h.homework.subject, kind: h.homework.kind, due: h.homework.dueDate, status: h.status, note: h.note })),
        },
        attendance: {
          ...attendanceSummary(attendance),
          list: absences.map((a) => ({
            id: a.id,
            date: a.session.date,
            time: `${a.session.startTime}–${a.session.endTime}`,
            subject: a.session.subject,
            teacher: a.session.teacher.name,
            status: a.status,
          })),
        },
      };
    }),
  );
}

export type ParentReport = Awaited<ReturnType<typeof buildParentReports>>[number];

/**
 * Açık lise veli karnesi eki (hazırlık yeteneği açıksa): şu anki dönemin dersleri (son deneme durumu ve resmî sonuç),
 * en yakın resmî sınav ve kredi özeti. Karne hangi tarih aralığı için açılırsa açılsın bugünkü durumu gösterir.
 */
async function openHighSchoolData(ownerId: string, studentIds: string[], today: string) {
  if (!await hasCapability(ownerId, "readiness")) return null;
  const [readiness, credit, exam] = await Promise.all([readinessOverview(ownerId), creditOverview(ownerId, studentIds), nextOfficialExam(ownerId, today)]);
  const wanted = new Set(studentIds);
  return {
    exam,
    courses: new Map(readiness.students.filter((s) => wanted.has(s.id)).map((s) => [s.id, s.courses.map((c) => ({
      code: c.code, name: c.name, status: c.status, score: c.score, official: c.official,
    }))])),
    credits: new Map(credit.students.map((s) => [s.id, {
      total: s.summary.total, required: s.summary.required, remaining: s.summary.remaining, prior: s.summary.prior,
      inProgressCredit: s.summary.inProgressCredit,
      suggested: s.summary.suggested.map((c) => ({ code: c.code, name: c.name, credit: c.credit })),
    }])),
  };
}

/**
 * Okul kayıtları eki (yetenek açıksa): aktif yılın dönem dönem okul notları, yıl sonu ortalaması, yıllık okul
 * devamsızlığı ve sınıra göre durumu; `includeRisk` ise zayıf dersler ve kalma/sorumluluk riski. Karne hangi tarih
 * aralığı için açılırsa açılsın yılın bugünkü durumunu gösterir.
 */
async function schoolData(ownerId: string, studentIds: string[], includeRisk: boolean) {
  if (!await hasCapability(ownerId, "schoolRecords")) return null;
  const data = await schoolStandings(ownerId, studentIds);
  if (!data) return null;
  return {
    of: (studentId: string) => {
      const s = data.standings.get(studentId);
      if (!s) return null;
      return {
        terms: data.terms.map((t) => t.name),
        limits: data.limits,
        absence: s.absence,
        subjects: s.subjects.map((x) => ({ name: x.name, terms: x.terms, year: x.year })),
        weak: includeRisk ? s.weak : [],
        risk: includeRisk ? s.risk : ("none" as const),
      };
    },
  };
}

/** Kurumun filtreye uyan öğrencilerinin (numara sırasıyla) dönem karneleri. */
export async function parentReports(ownerId: string, filter: StudentFilter, from: string, to: string, options: ParentReportOptions = {}): Promise<ParentReport[]> {
  const students = await listStudents(ownerId, filter, "number");
  return buildParentReports(ownerId, students, from, to, options);
}

/**
 * Giriş gerektirmeyen karne: paylaşım anahtarıyla öğrencinin karnesi; anahtar geçersizse null. `optionsFor`: birimin
 * türe bağlı karne seçenekleri (birim anahtardan bulunduğu için sonradan sorulur).
 * Görüntüleyen kurum sahibi değilse "veli gördü" zamanı işlenir (kurumun kendi önizlemesi sayılmaz).
 */
export async function parentReportByToken(
  token: string, from: string, to: string, viewerId: string | null,
  optionsFor: (ownerId: string) => Promise<ParentReportOptions> = async () => ({}),
) {
  if (token.length < 20 || token.length > 64) return null;
  const student = await prisma.student.findUnique({ where: { parentTokenHash: tokenHash(token) }, include: { classroom: true } });
  if (!student || !parentLinkActive(student)) return null;
  if (viewerId !== student.ownerId) {
    await prisma.student.update({ where: { id: student.id }, data: { parentViewedAt: new Date() } });
  }
  const [report] = await buildParentReports(student.ownerId, [student], from, to, await optionsFor(student.ownerId));
  return report;
}

/** Veli paylaşım panelinin öğrenci satırı (ui/parent/share.ts > ShareStudent ile aynı şekil). */
function shareRow(s: StudentWithClass) {
  return {
    id: s.id,
    name: `${s.firstName} ${s.lastName}`,
    studentNo: s.studentNo,
    className: s.classroom?.name ?? "Kurum dışı",
    parentName: s.parentName,
    parentPhone: s.parentPhone,
    token: parentLinkToken(s),
    sharedAt: s.parentSharedAt?.toISOString() ?? null,
    viewedAt: s.parentViewedAt?.toISOString() ?? null,
    note: s.parentNote,
  };
}

/** Kurumun filtreye uyan öğrencileri, veli paylaşım durumlarıyla (numara sırasıyla). */
export async function parentShares(ownerId: string, filter: StudentFilter) {
  const students = await listStudents(ownerId, filter, "number");
  return students.map(shareRow);
}

/**
 * Veli karnesi linklerini yönetir.
 *  - share:  geçerli linki olmayanlara link oluşturur (geçerli olanı korur; süresi dolmuşsa yenisini üretir)
 *  - renew:  yeni link üretir (eski link geçersiz olur)
 *  - revoke: linki iptal eder
 * Başka kurumun öğrencileri sessizce atlanır.
 */
export async function manageParentLinks(ownerId: string, input: unknown) {
  const { action, studentIds } = parse(ParentLinksInput, input);
  const students = await prisma.student.findMany({ where: { ownerId, id: { in: studentIds } } });
  const out: Record<string, { token: string | null; sharedAt: string | null }> = {};
  for (const s of students) {
    const current = action === "share" ? parentLinkToken(s) : null;
    if (current) {
      out[s.id] = { token: current, sharedAt: s.parentSharedAt?.toISOString() ?? null };
      continue;
    }
    if (action === "revoke") {
      await prisma.student.update({ where: { id: s.id }, data: { parentToken: null, parentTokenHash: null, parentTokenSealed: null, parentSharedAt: null, parentViewedAt: null } });
      out[s.id] = { token: null, sharedAt: null };
      continue;
    }
    // renew ya da geçerli bağlantısı olmayan (hiç yok, süresi dolmuş, gösterilemiyor) öğrenciye yeni bağlantı
    const { token, hash, sealed } = issueSecretToken();
    const sharedAt = new Date();
    await prisma.student.update({ where: { id: s.id }, data: { parentToken: null, parentTokenHash: hash, parentTokenSealed: sealed, parentSharedAt: sharedAt, parentViewedAt: null } });
    out[s.id] = { token, sharedAt: sharedAt.toISOString() };
  }
  return out;
}

/** Veli karnesindeki öğretmen görüşünü kaydeder (en fazla 2000 karakter). Gövde: { studentId, note } */
export async function saveParentNote(ownerId: string, input: unknown) {
  const { studentId, note } = parse(ParentNoteInput, input);
  const st = await prisma.student.findFirst({ where: { id: studentId, ownerId }, select: { id: true } });
  if (!st) throw notFound("Bulunamadı.");
  await prisma.student.update({ where: { id: st.id }, data: { parentNote: note } });
}

/** Açılışta: eski düz metin veli anahtarlarını özet + şifreli kopyaya taşır (instrumentation-node). Taşınan sayısını döndürür. */
export async function sealLegacyParentLinks() {
  const rows = await prisma.student.findMany({ where: { parentToken: { not: null } }, select: { id: true, parentToken: true } });
  for (const { id, parentToken } of rows) {
    if (parentToken) {
      await prisma.student.update({ where: { id }, data: { parentToken: null, parentTokenHash: tokenHash(parentToken), parentTokenSealed: sealToken(parentToken) } });
    }
  }
  return rows.length;
}
