/** Analiz & Uyarılar merkezi için veri katmanı (sunucu). */
import { prisma } from "@/shared/db";
import { endOfDay, startOfDay, ymd } from "@/shared/date";
import { subjectKey } from "@/modules/catalog";
import { activeAcademicYear, mainClassroomsByDate, studentClassroomsByDate } from "@/modules/enrollment/server";
import { splitOutliers } from "@/shared/stats";
import { ExamSection, columnIndex, totalQuestions, parseSections, readStats, round2, sectionColumns, sectionIsSubject } from "@/modules/exams";
import { REPORTED_EXAM } from "@/modules/exams/server";
import { teacherSub } from "@/modules/schedule";


type YearDates = { startsOn: string; endsOn: string };
const examDates = (year?: YearDates | null) => year ? { gte: startOfDay(year.startsOn), lte: endOfDay(year.endsOn) } : undefined;

const TYPE_ORDER = ["LGS", "TYT", "AYT", "SERBEST"];
const mean = (a: number[]) => (a.length ? round2(a.reduce((s, x) => s + x, 0) / a.length) : null);

/** Kurumda sonucu olan sınav türleri (sabit sırada). */
export async function examTypesOf(ownerId: string, year?: YearDates | null) {
  const rows = await prisma.exam.findMany({ where: { ownerId, ...REPORTED_EXAM, date: examDates(year), results: { some: {} } }, select: { type: true }, distinct: ["type"] });
  const set = new Set(rows.map((r) => r.type));
  return TYPE_ORDER.filter((t) => set.has(t)).concat([...set].filter((t) => !TYPE_ORDER.includes(t)));
}

/* =============================== 1. Sınıf gelişimi =============================== */

/** `trim`: her hücrede (sınıf × deneme) uç değerler o grubun içinde ayrılır; `removed` kaç kişinin ayrıldığıdır. */
export async function classProgress(ownerId: string, type: string, section: string, trim = false, year?: YearDates | null) {
  const exams = (
    await prisma.exam.findMany({
      where: { ownerId, type, ...REPORTED_EXAM, date: examDates(year), results: { some: {} } },
      orderBy: { date: "asc" },
      include: { results: { select: { totalNet: true, score: true, stats: true, studentId: true } } },
    })
  ).map((e) => ({ ...e, secs: parseSections(e.sections) }));
  // Bölüm sütunları: tüm denemelerde geçen dersler (ilk görüldüğü sırayla; eşleme bölüm anahtarıyla, GLOSSARY.md)
  const columns = sectionColumns(exams.map((e) => e.secs));
  const sectionNames = columns.map((c) => c.name);
  const col = sectionNames.indexOf(section);
  const sel = col >= 0 ? section : "";
  const idxOf = new Map(exams.map((e) => [e.id, col >= 0 ? columnIndex(columns, e.secs, col) : -1]));

  const valueOf = (e: (typeof exams)[number], r: (typeof exams)[number]["results"][number]) => {
    if (!sel) return r.totalNet;
    const idx = idxOf.get(e.id) ?? -1;
    if (idx < 0) return null;
    return readStats(r.stats)[idx]?.net ?? null;
  };
  const maxOf = (e: (typeof exams)[number]) => {
    if (!sel) return totalQuestions(e.secs);
    const idx = idxOf.get(e.id) ?? -1;
    return idx >= 0 ? e.secs[idx].count : 0;
  };

  const classOn = await mainClassroomsByDate(ownerId, exams.flatMap((e) => e.results.map((r) => r.studentId)), exams.map((e) => ymd(e.date)));
  const classrooms = new Map<string, string>();
  const resultsByClass = exams.map((e) => {
    const groups = new Map<string, typeof e.results>();
    const date = ymd(e.date);
    for (const result of e.results) {
      const cls = classOn(result.studentId, date);
      const id = cls?.id ?? "_";
      classrooms.set(id, cls?.name ?? "Sınav günündeki sınıf bilinmiyor");
      const rows = groups.get(id) ?? [];
      rows.push(result);
      groups.set(id, rows);
    }
    return groups;
  });

  const cell = (list: (typeof exams)[number]["results"], e: (typeof exams)[number]) => {
    if (!trim) {
      const vals = list.map((r) => valueOf(e, r)).filter((v): v is number => v !== null);
      return { net: mean(vals), score: mean(list.map((r) => r.score)), n: list.length, removed: 0 };
    }
    const withVal = list.flatMap((r) => {
      const v = valueOf(e, r);
      return v === null ? [] : [{ v, score: r.score }];
    });
    const s = splitOutliers(withVal, (x) => x.v);
    return { net: mean(s.kept.map((x) => x.v)), score: mean(s.kept.map((x) => x.score)), n: list.length, removed: s.low.length + s.high.length };
  };

  const rows = [...classrooms].sort((a, b) => a[1].localeCompare(b[1], "tr", { numeric: true })).map(([id, name]) => ({
    id,
    name,
    cells: exams.map((e, index) => {
      const list = resultsByClass[index].get(id);
      return list ? cell(list, e) : null;
    }),
  }));
  const total = exams.map((e) => cell(e.results, e));

  return {
    sectionNames,
    section: sel,
    exams: exams.map((e) => ({ id: e.id, name: e.name, date: e.date, max: maxOf(e) })),
    rows,
    total,
  };
}

/* ========================== 2. Öğretmen / ders performansı ========================== */

const UNASSIGNED_TEACHER_ID = "__unassigned__";
const UNASSIGNED_LABEL = "Sorumlu atanmamış";

export async function teacherPerformance(ownerId: string) {
  const year = await activeAcademicYear(ownerId);
  const [courses, slots, exams] = await Promise.all([
    prisma.course.findMany({
      where: {
        ownerId,
        archivedAt: null,
        external: false,
        kind: { not: "STUDY" },
        classroom: { academicYearId: year?.id ?? null, archivedAt: null },
      },
      include: { teacher: true, classroom: true },
    }),
    prisma.scheduleSlot.findMany({
      where: { ownerId, classroom: { academicYearId: year?.id ?? null, archivedAt: null } },
      include: {
        teacher: true,
        classroom: true,
        course: { select: { id: true, name: true, subjectId: true, external: true, kind: true, archivedAt: true } },
      },
    }),
    prisma.exam.findMany({
      where: { ownerId, ...REPORTED_EXAM, date: examDates(year), results: { some: {} } },
      orderBy: { date: "asc" },
      include: { results: { select: { stats: true, studentId: true } } },
    }),
  ]);
  const classesOn = await studentClassroomsByDate(ownerId, exams.flatMap((e) => e.results.map((r) => r.studentId)), exams.map((e) => ymd(e.date)));
  const parsed = exams.map((e) => ({
    ...e,
    secs: parseSections(e.sections) as ExamSection[],
    results: e.results.map((r) => ({ ...r, classroomIds: classesOn(r.studentId, ymd(e.date)) })),
  }));

  type LessonEntry = {
    teacherId: string;
    teacher: string;
    branch: string;
    classroomId: string;
    className: string;
    courseId: string | null;
    subjectId: string | null;
    subject: string;
  };
  const courseById = new Map(courses.map((c) => [c.id, c]));
  const courseByClassSubj = new Map(courses.map((c) => [`${c.classroomId}|${subjectKey(c.name)}`, c]));
  const coursesWithSlotTeacher = new Set<string>();
  const entries = new Map<string, LessonEntry>();

  for (const sl of slots) {
    if (sl.course && (sl.course.external || sl.course.kind === "STUDY" || sl.course.archivedAt !== null)) continue;
    if (!sl.course && sl.lessonType === "ETUT") continue;
    const course = (sl.courseId ? courseById.get(sl.courseId) : undefined) ?? courseByClassSubj.get(`${sl.classroomId}|${subjectKey(sl.subject)}`);
    const courseId = sl.courseId ?? course?.id ?? null;
    const subjectId = sl.course?.subjectId ?? course?.subjectId ?? null;
    const subject = course?.name ?? sl.subject;
    if (courseId) coursesWithSlotTeacher.add(courseId);
    const key = `${sl.teacherId}|${sl.classroomId}|${courseId ?? subjectKey(subject)}`;
    if (!entries.has(key)) {
      entries.set(key, {
        teacherId: sl.teacherId,
        teacher: sl.teacher.name,
        branch: teacherSub(sl.teacher),
        classroomId: sl.classroomId,
        className: sl.classroom.name,
        courseId,
        subjectId,
        subject,
      });
    }
  }

  for (const course of courses) {
    if (course.teacher) {
      const key = `${course.teacher.id}|${course.classroomId}|${course.id}`;
      if (!entries.has(key)) {
        entries.set(key, {
          teacherId: course.teacher.id,
          teacher: course.teacher.name,
          branch: teacherSub(course.teacher),
          classroomId: course.classroomId,
          className: course.classroom.name,
          courseId: course.id,
          subjectId: course.subjectId,
          subject: course.name,
        });
      }
    } else if (!coursesWithSlotTeacher.has(course.id)) {
      const key = `${UNASSIGNED_TEACHER_ID}|${course.classroomId}|${course.id}`;
      entries.set(key, {
        teacherId: UNASSIGNED_TEACHER_ID,
        teacher: UNASSIGNED_LABEL,
        branch: "",
        classroomId: course.classroomId,
        className: course.classroom.name,
        courseId: course.id,
        subjectId: course.subjectId,
        subject: course.name,
      });
    }
  }

  const avgSection = (e: (typeof parsed)[number], idx: number, classroomId?: string, fallbackAll = false) => {
    const matched = classroomId ? e.results.filter((r) => r.classroomIds.has(classroomId)) : e.results;
    const pool = classroomId && fallbackAll && matched.length === 0 ? e.results : matched;
    return mean(
      pool
        .map((r) => readStats(r.stats)[idx]?.net)
        .filter((v): v is number => typeof v === "number"),
    );
  };

  type Row = {
    teacherId: string;
    teacher: string;
    branch: string;
    className: string;
    subject: string;
    section: string;
    type: string;
    count: number;
    firstExam: string;
    lastExam: string;
    exams: number;
    first: number | null;
    last: number | null;
    change: number | null;
    instAvg: number | null;
    diff: number | null;
    success: number | null;
  };
  const rows: Row[] = [];
  const unmatched: { teacher: string; className: string; subject: string; unassigned: boolean }[] = [];

  for (const entry of entries.values()) {
    // Doğrudan derse bağlanmış sınavlar o dersle, diğer sınavlar sınıf ve bölüm eşleşmesiyle değerlendirilir.
    const byType = new Map<string, { exam: (typeof parsed)[number]; idx: number; courseLinked: boolean }[]>();
    for (const e of parsed) {
      if (e.courseId) {
        if (e.courseId !== entry.courseId) continue;
        let idx = e.secs.findIndex((s) => sectionIsSubject(s, { id: entry.subjectId, name: entry.subject }));
        if (idx < 0 && e.secs.length === 1) idx = 0;
        if (idx < 0) continue;
        byType.set(e.type, [...(byType.get(e.type) ?? []), { exam: e, idx, courseLinked: true }]);
      } else {
        if (!e.results.some((r) => r.classroomIds.has(entry.classroomId))) continue;
        const idx = e.secs.findIndex((s) => sectionIsSubject(s, { id: entry.subjectId, name: entry.subject }));
        if (idx < 0) continue;
        byType.set(e.type, [...(byType.get(e.type) ?? []), { exam: e, idx, courseLinked: false }]);
      }
    }
    if (byType.size === 0) {
      unmatched.push({ teacher: entry.teacher, className: entry.className, subject: entry.subject, unassigned: entry.teacherId === UNASSIGNED_TEACHER_ID });
      continue;
    }
    for (const [type, list] of byType) {
      const f = list[0];
      const l = list[list.length - 1];
      const first = avgSection(f.exam, f.idx, entry.classroomId, f.courseLinked);
      const last = avgSection(l.exam, l.idx, entry.classroomId, l.courseLinked);
      const instAvg = avgSection(l.exam, l.idx);
      const count = l.exam.secs[l.idx].count;
      rows.push({
        teacherId: entry.teacherId,
        teacher: entry.teacher,
        branch: entry.branch,
        className: entry.className,
        subject: entry.subject,
        section: l.exam.secs[l.idx].name,
        type,
        count,
        firstExam: f.exam.name,
        lastExam: l.exam.name,
        exams: list.length,
        first,
        last,
        change: list.length > 1 && first !== null && last !== null ? round2(last - first) : null,
        instAvg,
        diff: last !== null && instAvg !== null ? round2(last - instAvg) : null,
        success: last !== null && count ? Math.round((last / count) * 100) : null,
      });
    }
  }
  rows.sort(
    (a, b) =>
      Number(a.teacherId === UNASSIGNED_TEACHER_ID) - Number(b.teacherId === UNASSIGNED_TEACHER_ID) ||
      a.teacher.localeCompare(b.teacher, "tr") ||
      a.className.localeCompare(b.className, "tr", { numeric: true }) ||
      a.subject.localeCompare(b.subject, "tr") ||
      a.type.localeCompare(b.type),
  );

  const teachers = [...new Set(rows.map((r) => r.teacherId))].map((id) => {
    const list = rows.filter((r) => r.teacherId === id);
    const changes = list.map((r) => r.change).filter((v): v is number => v !== null);
    const diffs = list.map((r) => r.diff).filter((v): v is number => v !== null);
    const succ = list.map((r) => r.success).filter((v): v is number => v !== null);
    return {
      id,
      name: list[0].teacher,
      branch: list[0].branch,
      unassigned: id === UNASSIGNED_TEACHER_ID,
      rows: list,
      avgChange: mean(changes),
      avgDiff: mean(diffs),
      avgSuccess: succ.length ? Math.round(succ.reduce((a, b) => a + b, 0) / succ.length) : null,
    };
  });
  unmatched.sort(
    (a, b) =>
      Number(a.unassigned) - Number(b.unassigned) ||
      a.teacher.localeCompare(b.teacher, "tr") ||
      a.className.localeCompare(b.className, "tr", { numeric: true }) ||
      a.subject.localeCompare(b.subject, "tr"),
  );
  // Boş ekranda neyin eksik olduğunu ayırmak için: tanımlı ders var mı, sonucu olan sınav var mı.
  return { teachers, rows, unmatched, year: year ? { year: year.year } : null, lessons: entries.size, exams: parsed.length };
}
