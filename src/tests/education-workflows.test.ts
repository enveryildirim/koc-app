import { execFile } from "node:child_process";
import { rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import writeExcel from "write-excel-file/node";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { assessmentSheet, createAssessment, createRubric, importWrittenResults, saveScore } from "@/modules/assessment/server";
import { createSubject, listSubjects } from "@/modules/catalog/server";
import { PERIOD_COURSE_HEADERS, PERIOD_COURSE_SHEET } from "@/modules/enrollment/period-course-template";
import { activateAcademicYear, addClassMember, classPeriodCourses, createAcademicYear, createClassroom, createStudent, importOfficialResults, importPeriodCourses, importPriorCredits, setPriorCredit, academicTermOn, saveAcademicTerms, saveLevelDecisions, promotionPlacement, placePromotedStudents, importStudents, nextStudentNo, officialResultTemplate, setOfficialResult, importSchoolRecords, schoolGradeSheet, setSchoolAbsence, setSchoolGrade, studentOfficialResults, studentPeriodCourses, updateStudent } from "@/modules/enrollment/server";
import { periodExamFormSpec } from "@/modules/exams/form-code";
import { periodExamSummary } from "@/modules/exams/period-exam";
import {
  copyPeriodExamToDraft, correctPeriodExamKey, createExam, createExamFromBank, createPracticeBundle, createPeriodExam, deleteExam, deletePeriodExamDraft, examAbsentees, examReport,
  findPeriodExam, findPeriodExamDraft, getExam, importResults, listExams, listPeriodExamDrafts, listPeriodExamReports, periodExamPrint, practiceSuggestions, previewPeriodExam,
  periodExamCandidates, periodExamQuestions, savePeriodExamDraft, savePeriodExamScans, studentPeriodExamHistory, updateExam, updatePeriodExamDetails,
} from "@/modules/exams/server";
import type { Features, InstitutionType } from "@/modules/identity";
import { hasCapability, requireCapability } from "@/modules/identity/server";
import { addHomeworkItem, continueHomework, createHomework, deleteHomework, deleteHomeworkItem, findHomework, homeworkForLesson, setHomeworkCheck, homeworkCandidates, listHomework, memorizationDebts, memorizationSheet, setHomeworkStatuses, upcomingPerformanceTasks, updateHomework } from "@/modules/homework/server";
import { addLessonTopic, calendarFeed, classTopicsForPeriod, createEvent, createPlan, deleteExtraTopic, findPlan, nextOfficialExam, setTopicDone, topicsForLesson, updatePlan, upcomingSchoolExams } from "@/modules/planning/server";
import { createWrittenItems, updateWrittenItem } from "@/modules/question-bank/server";
import {
  bulkSaveRatings, creditOverview, curriculumTracking, institutionDashboard, successScores, parentReports, promotionList,
  readTermReportLogo, removeTermReportLogo, saveEvaluationFormConfig, saveTermComment, saveTermReportDesign,
  saveTermReportNote, saveTermReportSelection, teacherPerformance, teacherTermComments, termReport,
  uploadTermReportLogo, readinessOverview, absenceNotices, reportPeriod, saveReportPeriod, weeklyReports,
  saveAbsenceLimits, saveGraduationSettings, updateAbsenceNotice, schoolStandings, schoolWatchList,
  saveReadinessSettings, studentOverview,
} from "@/modules/reporting/server";
import { addPeriodCourses, createCourse, createSlots, createTeacher, lessonsOn, takeAttendance } from "@/modules/schedule/server";
import { changeClassCourse, removeClassroom, storeCurriculumSet } from "@/modules/school-administration/server";
import { prisma } from "@/shared/db";
import { addDays, ymd } from "@/shared/date";
import { encodeFormCode } from "@/shared/omr/form-code";

const database = vi.hoisted(() => ({ directory: "", url: "" }));

vi.mock("server-only", () => ({}));
vi.mock("@/shared/db", async () => {
  const { PrismaClient } = await import("@prisma/client");
  const { mkdtemp, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  database.directory = await mkdtemp(join(tmpdir(), "derstakip-tests-"));
  const path = join(database.directory, "education.db");
  await writeFile(path, "");
  database.url = `file:${path}`;
  return { prisma: new PrismaClient({ datasourceUrl: database.url }) };
});

const schoolDay = "2026-12-14";
const academicYear = { year: 2026, startsOn: "2026-09-07", endsOn: "2027-06-25" };

beforeAll(async () => {
  const cli = createRequire(import.meta.url).resolve("prisma/build/index.js");
  const schema = fileURLToPath(new URL("../../prisma/schema.prisma", import.meta.url));
  await promisify(execFile)(process.execPath, [cli, "migrate", "deploy", "--schema", schema], {
    env: { ...process.env, DATABASE_URL: database.url, CHECKPOINT_DISABLE: "1" },
  });
}, 20_000);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${schoolDay}T12:00:00Z`));
});

afterAll(async () => {
  vi.useRealTimers();
  await prisma.$disconnect();
  await rm(database.directory, { recursive: true, force: true });
});

async function institution(name: string, type: InstitutionType = "HIGH_SCHOOL", features: Features = {}) {
  const { id: groupId } = await prisma.institutionGroup.create({ data: { name } });
  const { id: ownerId } = await prisma.institution.create({ data: { name, groupId, type, features: JSON.stringify(features) } });
  const year = await createAcademicYear(ownerId, academicYear);
  await activateAcademicYear(ownerId, year.id);
  return { ownerId, academicYearId: year.id };
}

function student(ownerId: string, studentNo: string, firstName: string, classroomId?: string) {
  return createStudent(ownerId, { studentNo, firstName, lastName: "Test", classroomId });
}

type CourseRow = [studentNo: string, studentName: string, code: string, subject: string, credit: number, session: number, coursePeriod: number];

async function rosterUpload(rows: CourseRow[], academicYearId: string, options: {
  approval?: string;
  replace?: boolean;
  createMissingSubjects?: boolean;
  subjects?: Record<number, string>;
} = {}) {
  const headings = ["Öğrenci No", "Ad Soyad", "Ders Kodu", "Ders Adı", "Kredi", "Oturum", "Ders Dönemi"];
  const sheet = [headings, ...rows].map((row) => row.map((value) => ({ value })));
  const buffer = await writeExcel(sheet, { sheet: "Detaylı Liste", buffer: true });
  const form = new FormData();
  form.set("file", new File([new Uint8Array(buffer)], "dersler.xlsx"));
  form.set("options", JSON.stringify({ academicYearId, term: 1, ...options }));
  return form;
}

function question(subject: string, stem: string, answer: string, tags: { grade?: string; topic?: string } = {}) {
  return { subject, stem, answer, type: "MC", options: ["Bir", "İki", "Üç", "Dört"], ...tags };
}

describe("Eğitim akışları", () => {
  it("kısa ve uzun öğrenci numaralarını aynı kurumda aktarır ve aynen saklar", async () => {
    const { ownerId } = await institution("Öğrenci aktarımı");
    const imported = await importStudents(ownerId, [
      { studentNo: " 8000000001 ", firstName: "Bir", lastName: "Test", className: "12" },
      { studentNo: 8_000_000_002, firstName: "İki", lastName: "Test", className: "11" },
      { studentNo: "007", firstName: "Üç", lastName: "Test", className: "7" },
      { firstName: "Dört", lastName: "Test" },
      { studentNo: "1000000000000", firstName: "Beş", lastName: "Test" },
    ]);
    expect(imported).toMatchObject({ created: 4, updated: 0, numbered: 1, errors: [expect.stringMatching(/1–12 haneli/)] });

    const students = await prisma.student.findMany({ where: { ownerId }, include: { classroom: true } });
    expect(students.map(({ studentNo, classroom }) => [studentNo, classroom?.name])).toEqual(expect.arrayContaining([
      ["8000000001", "12"], ["8000000002", "11"], ["007", "7"], ["8000000003", undefined],
    ]));
    expect(await nextStudentNo(ownerId)).toBe("8000000004");
  });

  it("Dahili ders: ek grup üyesi yoklama ve sözlüye girer, grup dışındaki öğrenciye kayıt düşmez", async () => {
    const { ownerId } = await institution("Dahili Dersler", "INTERNAL_COURSES");
    const home = await createClassroom(ownerId, { name: "Ana Grup" });
    const group = await createClassroom(ownerId, { name: "Kur’an Grubu" });
    const member = await student(ownerId, "101", "Ali", home.id);
    const outside = await student(ownerId, "102", "Ece", home.id);
    await addClassMember(ownerId, group.id, { studentId: member.id });
    const teacher = await createTeacher(ownerId, { name: "Ders Öğretmeni" });
    const otherTeacher = await createTeacher(ownerId, { name: "Başka Öğretmen" });
    const course = await createCourse(ownerId, { classroomId: group.id, name: "Kur’an-ı Kerîm", kind: "RELIGIOUS", teacherId: teacher.id });
    const [slotId] = await createSlots(ownerId, {
      classroomId: group.id, courseId: course.id, teacherId: teacher.id, dayOfWeek: 1, startTime: "10:00", endTime: "10:45",
    });
    const attendance = { date: schoolDay, slotId, statuses: { [member.id]: "PRESENT", [outside.id]: "ABSENT" } };
    await expect(takeAttendance(ownerId, attendance, { teacherId: otherTeacher.id })).rejects.toMatchObject({ kind: "not_found" });
    const { sessionId } = await takeAttendance(ownerId, attendance, { teacherId: teacher.id });
    const saved = await prisma.attendance.findMany({ where: { sessionId }, select: { studentId: true, status: true } });
    expect(saved).toEqual([{ studentId: member.id, status: "PRESENT" }]);

    const rubric = await createRubric(ownerId, { name: "Okuma", criteria: [{ name: "Akıcılık", max: 60 }, { name: "Tecvit", max: 40 }] });
    const assessment = await createAssessment(ownerId, { courseId: course.id, rubricId: rubric.id, date: schoolDay, type: "ORAL" });
    await expect(saveScore(ownerId, assessment.id, { studentId: outside.id, scores: [50, 30] }, { teacherId: teacher.id })).rejects.toMatchObject({ kind: "invalid" });
    await saveScore(ownerId, assessment.id, { studentId: member.id, scores: [50, 30] }, { teacherId: teacher.id });
    const sheet = await assessmentSheet(ownerId, assessment.id, { teacherId: teacher.id });
    expect(sheet?.students).toMatchObject([{ id: member.id, guest: home.name, score: { percent: 80 } }]);
  });

  it("Örgün lise: ortak TYT denemesi B kitapçığını puanlar ve şube değişse de sınav tarihindeki şubeyi korur", async () => {
    const { ownerId } = await institution("Örgün Lise");
    const classA = await createClassroom(ownerId, { name: "12-A", level: "12" });
    const classB = await createClassroom(ownerId, { name: "12-B", level: "12" });
    const participant = await student(ownerId, "101", "Arda", classA.id);
    const absent = await student(ownerId, "102", "Ela", classA.id);
    await student(ownerId, "103", "Ozan", classB.id);
    const course = await createCourse(ownerId, { classroomId: classA.id, name: "Matematik", kind: "SCHOOL" });
    const { id } = await createExam(ownerId, { name: "Ortak TYT", type: "TYT", date: schoolDay, booklets: 2, courseId: course.id });
    const exam = await getExam(ownerId, id);
    expect(exam.secs.map(({ name, count }) => [name, count])).toEqual([
      ["Türkçe", 40], ["Sosyal Bilimler", 20], ["Temel Matematik", 40], ["Fen Bilimleri", 20],
    ]);
    const sections = exam.secs.map(({ name, count }) => ({
      name, count, keyA: `AB${"A".repeat(count - 2)}`, bOrder: [1, 0, ...Array.from({ length: count - 2 }, (_, i) => i + 2)],
    }));
    await updateExam(ownerId, id, { sections });
    const answers = sections.map(({ count }) => `BA${"A".repeat(count - 2)}`).join("");
    await expect(importResults(ownerId, id, { rows: [{ studentNo: "00101", booklet: "B", answers }], source: "TXT" }))
      .resolves.toMatchObject({ saved: 1 });
    expect((await examReport(ownerId, id))?.rows).toMatchObject([{ studentId: participant.id, className: "12-A", totalNet: 120 }]);

    vi.setSystemTime(new Date("2026-12-15T12:00:00Z"));
    await updateStudent(ownerId, participant.id, { studentNo: "101", firstName: "Arda", lastName: "Test", classroomId: classB.id });
    await updateExam(ownerId, id, { sections: sections.map((section, i) => i === 0 ? { ...section, keyA: `AC${section.keyA.slice(2)}` } : section) });
    expect((await examReport(ownerId, id))?.rows).toMatchObject([{ studentId: participant.id, className: "12-A", totalNet: 118.75 }]);
    const roll = await examAbsentees(ownerId, id);
    expect(roll.expected).toBe(2);
    expect(roll.missing.map(({ id }) => id)).toEqual([absent.id]);
  });

  it("Öğrenci sayfası: aynı türde bölümleri farklı denemelerde netler sıraya göre değil derse göre birleşir", async () => {
    const { ownerId } = await institution("Serbest Deneme");
    const classroom = await createClassroom(ownerId, { name: "10-A", level: "10" });
    const { id: studentId } = await student(ownerId, "201", "Kerem", classroom.id);
    const serbest = async (name: string, date: string, sections: { name: string; key: string }[], answers: string) => {
      const { id } = await createExam(ownerId, { name, type: "SERBEST", date, booklets: 1 });
      await updateExam(ownerId, id, { sections: sections.map((s) => ({ name: s.name, count: s.key.length, keyA: s.key })) });
      await importResults(ownerId, id, { rows: [{ studentNo: "201", booklet: "A", answers }], source: "TXT" });
    };
    // 1. deneme: Türkçe 4, Matematik 2 net. 2. deneme: Matematik 4, Fizik 1 net.
    await serbest("Serbest 1", "2026-12-07", [{ name: "Türkçe", key: "AAAA" }, { name: "Matematik", key: "BBBB" }], "AAAABB  ");
    await serbest("Serbest 2", "2026-12-14", [{ name: "Matematik", key: "CCCC" }, { name: "Fizik", key: "DDDD" }], "CCCCD   ");

    const [group] = (await studentOverview(ownerId, studentId)).examsByType;
    expect(group).toMatchObject({ type: "SERBEST", sections: ["Türkçe", "Matematik", "Fizik"], maxNet: 8 });
    expect(group.rows.map((r) => r.nets)).toEqual([[4, 2, null], [null, 4, 1]]);
    // Matematik ortalaması iki denemenin Matematik netidir (2 ve 4); Türkçe neti Matematik'e karışmaz.
    expect(group.avgNets).toEqual([4, 3, 1]);
  });

  it("Kısa deneme gelişimi ve ortalamayı bozmaz; Özet yalnız sonucu girilmiş denemeyi gösterir", async () => {
    const { ownerId } = await institution("Kısa Deneme");
    const classroom = await createClassroom(ownerId, { name: "10-A", level: "10" });
    const { id: studentId } = await student(ownerId, "301", "Kerem", classroom.id);
    const today = ymd();
    const exam = async (name: string, date: string, count: number, correct?: number) => {
      const { id } = await createExam(ownerId, { name, type: "SERBEST", date, booklets: 1 });
      await updateExam(ownerId, id, { sections: [{ name: "Matematik", count, keyA: "A".repeat(count) }] });
      if (correct !== undefined) await importResults(ownerId, id, { rows: [{ studentNo: "301", booklet: "A", answers: "A".repeat(correct).padEnd(count) }], source: "TXT" });
    };
    await exam("Uzun 1", addDays(today, -20), 40, 30);
    await exam("Uzun 2", addDays(today, -10), 40, 32);
    await exam("Kısa", addDays(today, -2), 10, 9);
    await exam("Gelecek", addDays(today, 5), 40);

    const { rows: [score] } = await successScores(ownerId);
    expect(score.signals).toMatchObject({ nets: [{ name: "Uzun 1", net: 30 }, { name: "Uzun 2", net: 32 }], netsLength: "40" });
    const [group] = (await studentOverview(ownerId, studentId)).examsByType;
    expect(group).toMatchObject({ avgTotal: 31, avgNets: [31], comparedLength: "40" });
    expect(group.rows).toHaveLength(3);
    expect((await institutionDashboard(ownerId)).exams.map((e) => [e.name, e.avgNet])).toEqual([["Kısa", 9], ["Uzun 2", 32], ["Uzun 1", 30]]);
  });

  it("Açık lise: Excel önizlemesi onay bekler, aynı dosya kayıt çoğaltmaz ve kurumlar birbirinin dönemine erişemez", async () => {
    const { ownerId, academicYearId } = await institution("Açık Lise Aktarım", "OPEN_HIGH_SCHOOL");
    const other = await institution("Başka Açık Lise", "OPEN_HIGH_SCHOOL");
    const first = await student(ownerId, "101", "Ali");
    const second = await student(ownerId, "102", "Ayşe");
    const rows: CourseRow[] = [
      ["101", "Ali Test", "998", "Matematik 1", 5, 2, 1],
      ["102", "Ayşe Test", "998", "Matematik 1", 6, 1, 1],
    ];
    const missing = await importPeriodCourses(ownerId, await rosterUpload(rows, academicYearId));
    expect(missing.approval).toBeNull();
    expect(missing.issues).toContainEqual(expect.objectContaining({ blocking: true, message: expect.stringContaining("998") }));
    const options = { createMissingSubjects: true };
    const form = await rosterUpload(rows, academicYearId, options);
    await expect(importPeriodCourses(other.ownerId, form)).rejects.toMatchObject({ kind: "not_found" });
    const preview = await importPeriodCourses(ownerId, form);
    expect(preview.newSubjects).toEqual([{ code: "998", name: "Matematik 1" }]);
    expect(preview.counts).toEqual({ add: 2, update: 0, same: 0, remove: 0 });
    expect(preview.issues).toContainEqual(expect.objectContaining({ blocking: false, message: expect.stringContaining("kredi") }));
    expect(await studentPeriodCourses(ownerId, first.id)).toEqual([]);
    expect(await listSubjects(ownerId)).toEqual([]);
    expect(preview.approval).toBeTruthy();
    const approval = preview.approval ?? "";
    const changed: CourseRow[] = [["101", "Ali Test", "998", "Matematik 1", 7, 2, 1], rows[1]];
    await expect(importPeriodCourses(ownerId, await rosterUpload(changed, academicYearId, { ...options, approval }))).rejects.toMatchObject({ kind: "conflict" });
    expect(await listSubjects(ownerId)).toEqual([]);
    const confirmed = await rosterUpload(rows, academicYearId, { ...options, approval });
    await expect(importPeriodCourses(ownerId, confirmed)).resolves.toMatchObject({ saved: true });
    await expect(importPeriodCourses(ownerId, confirmed)).resolves.toMatchObject({ saved: true, newSubjects: [] });
    const again = await importPeriodCourses(ownerId, form);
    expect(again.counts).toEqual({ add: 0, update: 0, same: 2, remove: 0 });
    expect(await listSubjects(ownerId)).toMatchObject([{ code: "998", name: "Matematik 1" }]);
    expect(await studentPeriodCourses(ownerId, first.id)).toMatchObject([{ term: 1, coursePeriod: 1, credit: 5, session: "2" }]);
    expect(await studentPeriodCourses(ownerId, second.id)).toMatchObject([{ credit: 6 }]);
    expect(await studentPeriodCourses(other.ownerId, first.id)).toEqual([]);
  });

  it("Açık lise: sınıfın dersleri öğrencilerin dönem derslerinden seçilerek eklenir", async () => {
    const { ownerId, academicYearId } = await institution("Açık Lise Sınıf Dersleri", "OPEN_HIGH_SCHOOL");
    const other = await institution("Dersleri Ayrı Açık Lise", "OPEN_HIGH_SCHOOL");
    const cls = await createClassroom(ownerId, { name: "11/EN1" });
    const elsewhere = await createClassroom(ownerId, { name: "12/A" });
    const ali = await student(ownerId, "101", "Ali", cls.id);
    const extra = await student(ownerId, "102", "Hasan", elsewhere.id);
    const outside = await student(ownerId, "103", "Mehmet", elsewhere.id);
    await addClassMember(ownerId, cls.id, { studentId: extra.id });
    const [math, chemistry, physics] = await Promise.all([
      createSubject(ownerId, { name: "Matematik 4", code: "M4" }),
      createSubject(ownerId, { name: "Kimya 3", code: "K3", kind: "VOCATIONAL" }),
      createSubject(ownerId, { name: "Fizik 1", code: "F1" }),
    ]);
    const row = (studentId: string, subjectId: string, term = 1) => ({ academicYearId, term, studentId, subjectId, sourceCode: "", sourceName: "", category: "", session: "" });
    expect(await classPeriodCourses(ownerId, cls.id)).toBeNull();
    await prisma.studentPeriodCourse.createMany({ data: [row(ali.id, math.id), row(extra.id, math.id), row(ali.id, chemistry.id), row(outside.id, physics.id)] });

    const offer = await classPeriodCourses(ownerId, cls.id);
    expect(offer?.subjects.map((s) => [s.name, s.students])).toEqual([["Matematik 4", 2], ["Kimya 3", 1]]);
    expect(await classPeriodCourses(other.ownerId, cls.id)).toBeNull();

    // Sınıfın dönem derslerinde olmayan seçim ve başka kurum: hiçbir ders eklenmez
    await expect(addPeriodCourses(ownerId, { classroomId: cls.id, subjectIds: [math.id, physics.id] })).rejects.toMatchObject({ kind: "invalid" });
    await expect(addPeriodCourses(other.ownerId, { classroomId: cls.id, subjectIds: [math.id] })).rejects.toMatchObject({ kind: "invalid" });
    expect(await prisma.course.count({ where: { classroomId: cls.id } })).toBe(0);

    const both = { classroomId: cls.id, subjectIds: [math.id, chemistry.id] };
    expect((await addPeriodCourses(ownerId, both)).ids).toHaveLength(2);
    expect((await addPeriodCourses(ownerId, both)).ids).toEqual([]);
    const courses = await prisma.course.findMany({ where: { classroomId: cls.id }, orderBy: { name: "asc" } });
    expect(courses).toMatchObject([{ name: "Kimya 3", kind: "VOCATIONAL", teacherId: null }, { name: "Matematik 4", kind: "SCHOOL" }]);

    // Arşivdeki ders yeniden açılmaz, geri alınır
    await prisma.course.update({ where: { id: courses[0].id }, data: { archivedAt: new Date() } });
    expect((await addPeriodCourses(ownerId, both)).ids).toEqual([courses[0].id]);
    expect(await prisma.studentPeriodCourse.count({ where: { academicYearId } })).toBe(4);
  });

  it("Açık lise: standart Excel şablonu sütun sırasından bağımsız olarak asgari bilgilerle aktarılır", async () => {
    const { ownerId, academicYearId } = await institution("Açık Lise Excel Şablonu", "OPEN_HIGH_SCHOOL");
    const first = await student(ownerId, "101", "Ali");
    const math = await createSubject(ownerId, { name: "Matematik 1", code: "998" });
    const headings = [PERIOD_COURSE_HEADERS.code, PERIOD_COURSE_HEADERS.studentNo, PERIOD_COURSE_HEADERS.subjectName];
    const sheet = [headings, [math.code, 101, math.name]].map((row) => row.map((value) => ({ value })));
    const buffer = await writeExcel([[[{ value: "Talimatlar" }]], sheet], {
      sheets: ["Açıklama", PERIOD_COURSE_SHEET], buffer: true,
    });
    const form = new FormData();
    form.set("file", new File([new Uint8Array(buffer)], "donemlik-dersler.xlsx"));
    const options = { academicYearId, term: 1 };
    form.set("options", JSON.stringify(options));

    const preview = await importPeriodCourses(ownerId, form);
    expect(preview.issues).toEqual([]);
    expect(preview.studentMatches).toMatchObject([{ id: first.id, name: "Ali Test" }]);
    expect(preview.counts.add).toBe(1);
    expect(preview.approval).toBeTruthy();

    form.set("options", JSON.stringify({ ...options, approval: preview.approval }));
    await expect(importPeriodCourses(ownerId, form)).resolves.toMatchObject({ saved: true });
    expect(await studentPeriodCourses(ownerId, first.id)).toMatchObject([{ subjectId: math.id, credit: null, coursePeriod: null }]);
  });

  it("Açık lise: çakışan katalog adı elle eşleştirilir ve mevcut dersin kodu korunur", async () => {
    const { ownerId, academicYearId } = await institution("Açık Lise Ders Eşleştirme", "OPEN_HIGH_SCHOOL");
    const first = await student(ownerId, "101", "Ali");
    const existing = await createSubject(ownerId, { name: "Matematik 1", code: "MAT1" });
    const rows: CourseRow[] = [
      ["101", "Ali Test", "998", "MATEMATİK - 1", 5, 2, 1],
      ["101", "Ali Test", "133", "Tarih 3", 2, 1, 3],
    ];
    const options = { createMissingSubjects: true };
    const preview = await importPeriodCourses(ownerId, await rosterUpload(rows, academicYearId, options));
    expect(preview.approval).toBeNull();
    expect(preview.newSubjects).toEqual([{ code: "133", name: "Tarih 3" }]);
    expect(preview.issues).toContainEqual(expect.objectContaining({ blocking: true, message: expect.stringContaining("MAT1") }));
    expect(await listSubjects(ownerId)).toHaveLength(1);

    const matching = { ...options, subjects: { 2: existing.id } };
    const matched = await importPeriodCourses(ownerId, await rosterUpload(rows, academicYearId, matching));
    const confirmed = await rosterUpload(rows, academicYearId, { ...matching, approval: matched.approval ?? "" });
    await expect(importPeriodCourses(ownerId, confirmed)).resolves.toMatchObject({ saved: true });
    expect((await studentPeriodCourses(ownerId, first.id)).find((row) => row.sourceCode === "998"))
      .toMatchObject({ subjectId: existing.id, subject: { code: "MAT1" } });
    expect(await listSubjects(ownerId)).toHaveLength(2);
  });

  it("Açık lise: tek denemede kişisel kitapçıklar korunur, optik doğru öğrenciye bağlanır ve anahtar düzeltmesi ders puanını yeniler", async () => {
    const { ownerId, academicYearId } = await institution("Açık Lise Denemesi", "OPEN_HIGH_SCHOOL");
    const other = await institution("Karnenin Açılmadığı Kurum");
    const first = await student(ownerId, "101", "Ali");
    const second = await student(ownerId, "102", "Ayşe");
    const math = await createSubject(ownerId, { name: "Matematik 1", code: "998" });
    const history = await createSubject(ownerId, { name: "Tarih 3", code: "133" });
    const rows: CourseRow[] = [
      ["101", "Ali Test", "998", math.name, 5, 1, 1],
      ["102", "Ayşe Test", "998", math.name, 5, 1, 1],
      ["102", "Ayşe Test", "133", history.name, 2, 2, 3],
    ];
    const preview = await importPeriodCourses(ownerId, await rosterUpload(rows, academicYearId));
    await importPeriodCourses(ownerId, await rosterUpload(rows, academicYearId, { approval: preview.approval ?? "" }));

    const mathQuestion = question(math.name, "Toplama işleminin sonucu kaçtır?", "A");
    const historyQuestion = question(history.name, "Belgenin tarihini hangi kaynak doğrular?", "B");
    const { ids: [mathItem, historyItem] } = await createWrittenItems(ownerId, [mathQuestion, historyQuestion], [null, null]);
    const setup = {
      name: "Kişisel Deneme", date: schoolDay, academicYearId, term: 1, choices: 4, studentIds: [first.id, second.id],
      sets: [{ subjectId: math.id, items: [mathItem] }, { subjectId: history.id, items: [historyItem] }],
    };
    const draft = await previewPeriodExam(ownerId, setup);
    expect(draft.participants.map(({ id, questionCount }) => ({ id, questionCount }))).toEqual([
      { id: first.id, questionCount: 1 }, { id: second.id, questionCount: 2 },
    ]);
    const input = { ...setup, approval: draft.approval, requestId: draft.requestId };
    const { id } = await createPeriodExam(ownerId, input);
    await expect(createPeriodExam(ownerId, input)).resolves.toEqual({ id });
    expect((await listExams(ownerId)).map((exam) => exam.id)).toEqual([id]);

    const print = await periodExamPrint(ownerId, id);
    const short = print?.participants.find(({ studentId }) => studentId === first.id);
    const long = print?.participants.find(({ studentId }) => studentId === second.id);
    if (!print || !short || !long) throw new Error("Her iki katılımcıya kitapçık atanmalı.");
    const shortCode = periodExamFormSpec(print.exam, short, print.formVersion).examCode ?? "";
    const longCode = periodExamFormSpec(print.exam, long, print.formVersion).examCode ?? "";
    const sheet = { key: "1", studentNo: "102", booklet: "A", answers: [[0], [1]] };
    await expect(savePeriodExamScans(ownerId, id, second.id, { sheets: [{ ...sheet, paperCode: encodeFormCode(shortCode, "p") }] }))
      .resolves.toMatchObject({ outcomes: [{ status: "form" }] });
    await expect(savePeriodExamScans(ownerId, id, second.id, { sheets: [{ ...sheet, answers: [[0]], paperCode: encodeFormCode(longCode, "p") }] }))
      .resolves.toMatchObject({ outcomes: [{ status: "answers" }] });
    await expect(savePeriodExamScans(ownerId, id, second.id, { sheets: [{ ...sheet, paperCode: encodeFormCode(longCode, "p") }] }))
      .resolves.toMatchObject({ outcomes: [{ status: "saved" }] });
    expect(await studentPeriodExamHistory(ownerId, second.id)).toMatchObject([
      { id: math.id, attempts: [{ status: "graded", score: 100 }] },
      { id: history.id, attempts: [{ status: "graded", score: 100 }] },
    ]);

    const keep = rows.slice(0, 2);
    const removal = await importPeriodCourses(ownerId, await rosterUpload(keep, academicYearId, { replace: true }));
    expect(removal.counts.remove).toBe(1);
    await importPeriodCourses(ownerId, await rosterUpload(keep, academicYearId, { replace: true, approval: removal.approval ?? "" }));
    await updateWrittenItem(ownerId, historyItem, { ...historyQuestion, stem: "Soru daha sonra değiştirildi." });
    const after = await periodExamPrint(ownerId, id, second.id);
    expect(after?.questions[historyItem]?.content?.stem).toBe(historyQuestion.stem);
    expect(after?.participants[0].assigned.map(({ subjectId }) => subjectId)).toEqual([math.id, history.id]);
    const key = (await findPeriodExam(ownerId, id))?.keys.find(({ subjectId }) => subjectId === history.id);
    if (!key) throw new Error("Tarih cevap anahtarı bulunamadı.");
    await correctPeriodExamKey(ownerId, id, { subjectId: history.id, key: "C", version: key.version });
    expect((await studentPeriodExamHistory(ownerId, second.id)).find(({ id }) => id === history.id)?.attempts)
      .toMatchObject([{ status: "graded", score: 0 }]);
    expect(await listPeriodExamReports(ownerId)).toMatchObject([{ id, academicYear: 2026, term: 1, results: 1 }]);
    expect(await listPeriodExamReports(other.ownerId)).toEqual([]);
    expect(await findPeriodExam(other.ownerId, id, second.id)).toBeNull();
    expect((await findPeriodExam(ownerId, id, second.id))?.participants).toMatchObject([{ studentId: second.id, grades: [{ score: 100 }, { score: 0 }] }]);
    const forReport = await findPeriodExam(ownerId, id);
    if (!forReport) throw new Error("Dönem denemesi raporu bulunamadı.");
    expect(periodExamSummary(forReport.subjects, forReport.sections, forReport.participants)).toMatchObject({
      booklets: 2, results: 1, withoutBooklet: 0,
      courses: [
        { id: math.id, assigned: 2, received: 1, scored: 1, average: 100 },
        { id: history.id, assigned: 1, received: 1, scored: 1, average: 0 },
      ],
    });
    const correctedKey = forReport.keys.find(({ subjectId }) => subjectId === history.id);
    if (!correctedKey) throw new Error("Düzeltilen Tarih anahtarı bulunamadı.");
    await correctPeriodExamKey(ownerId, id, { subjectId: history.id, key: "?", version: correctedKey.version });
    const cancelled = await findPeriodExam(ownerId, id);
    if (!cancelled) throw new Error("İptal edilen dersin raporu bulunamadı.");
    expect(periodExamSummary(cancelled.subjects, cancelled.sections, cancelled.participants).courses.find((course) => course.id === history.id))
      .toMatchObject({ assigned: 1, received: 1, scored: 0, average: null });
    const corrected = await periodExamPrint(ownerId, id, second.id);
    if (!corrected) throw new Error("Düzeltmeden sonra aynı kitapçık açılmalı.");
    expect(periodExamFormSpec(corrected.exam, corrected.participants[0], corrected.formVersion).examCode).toBe(longCode);

    const reports = await parentReports(ownerId, {}, schoolDay, schoolDay);
    expect(reports.find((report) => report.student.id === second.id)?.periodExams).toMatchObject([
      { examId: id, courses: [{ code: "998", d: 1, score: 100 }, { code: "133", d: 0, y: 0, score: null }] },
    ]);
    expect(reports.find((report) => report.student.id === first.id)?.periodExams).toEqual([]);
    expect(await parentReports(ownerId, {}, "2026-12-15", "2026-12-20")).toSatisfy((list: { periodExams: unknown[] }[]) => list.every((report) => !report.periodExams.length));

    // Hazırlık matrisi: bu dönemin dersleri (Tarih listeden çıktı) ve son deneme puanı; başka birim görmez
    const readiness = await readinessOverview(ownerId);
    expect(readiness.scope).toMatchObject({ academicYearId, term: 1, year: 2026 });
    expect(readiness.students.map((s) => ({ id: s.id, courses: s.courses.map((c) => [c.code, c.status, c.score]) }))).toEqual([
      { id: first.id, courses: [["998", "untested", null]] },
      { id: second.id, courses: [["998", "ready", 100]] },
    ]);
    expect(readiness.subjects).toMatchObject([{ id: math.id, students: 2, counts: { ready: 1, untested: 1, borderline: 0, notReady: 0 }, average: 100 }]);
    expect(readiness.totals).toEqual({ ready: 1, borderline: 0, notReady: 0, untested: 1 });
    await expect(saveReadinessSettings(ownerId, { ready: 50, pass: 60 })).rejects.toMatchObject({ kind: "invalid" });
    await saveReadinessSettings(ownerId, { ready: 100, pass: 99 });
    expect((await readinessOverview(ownerId)).thresholds).toEqual({ ready: 100, pass: 99 });
    expect((await readinessOverview(other.ownerId)).scope).toBeNull();

    // Resmî sonuçlar: şablon dönemin öğrenci–derslerinden; Excel önizle → onayla; elle giriş; başka birim yazamaz
    expect(await officialResultTemplate(ownerId, academicYearId, 1)).toEqual([["101", "Ali Test", "998", math.name, ""], ["102", "Ayşe Test", "998", math.name, ""]]);
    const resultUpload = async (lines: (string | number)[][], approval?: string) => {
      const sheet = [["Öğrenci No", "Ad Soyad", "Ders Kodu", "Puan"], ...lines].map((row) => row.map((value) => ({ value })));
      const form = new FormData();
      form.set("file", new File([new Uint8Array(await writeExcel(sheet, { sheet: "Resmî Sonuçlar", buffer: true }))], "sonuc.xlsx"));
      form.set("options", JSON.stringify({ academicYearId, term: 1, approval }));
      return form;
    };
    const bad = await importOfficialResults(ownerId, await resultUpload([["101", "", "998", 120]]));
    expect(bad).toMatchObject({ approval: null, issues: [{ row: 2, blocking: true }] });
    const resultRows = [["101", "", "998", "G"], ["0102", "", "998", 72], ["999", "", "998", 50], ["101", "", "441", 40], ["102", "", "998", 72]];
    const resultPreview = await importOfficialResults(ownerId, await resultUpload(resultRows));
    expect(resultPreview).toMatchObject({ saved: false, counts: { add: 2, update: 0, same: 0 } });
    expect(resultPreview.issues.map((i) => [i.row, i.blocking])).toEqual([[4, false], [5, false], [6, false]]);
    expect(await importOfficialResults(ownerId, await resultUpload(resultRows, resultPreview.approval ?? ""))).toMatchObject({ saved: true });
    expect((await readinessOverview(ownerId)).students.map((s) => s.courses.map((c) => c.official))).toEqual([[null], [72]]);
    await expect(importOfficialResults(ownerId, await resultUpload([["102", "", "998", 30]], resultPreview.approval ?? ""))).rejects.toMatchObject({ kind: "conflict" });
    await setOfficialResult(ownerId, { academicYearId, term: 1, studentId: first.id, subjectId: math.id, score: 48 });
    expect(await studentOfficialResults(ownerId, first.id)).toEqual(new Map([[`${academicYearId}:1:${math.id}`, 48]]));
    await setOfficialResult(ownerId, { academicYearId, term: 1, studentId: first.id, subjectId: math.id, score: "clear" });
    expect((await readinessOverview(ownerId)).students[0].courses[0].official).toBeUndefined();
    await expect(setOfficialResult(other.ownerId, { academicYearId, term: 1, studentId: first.id, subjectId: math.id, score: 90 })).rejects.toMatchObject({ kind: "not_found" });

    // Kredi: önceki kredi elle ve Excel ile; geçilen dersin kredisi sayılır, kalınan ders önerilir
    await setOfficialResult(ownerId, { academicYearId, term: 1, studentId: first.id, subjectId: math.id, score: 30 });
    await setPriorCredit(ownerId, { studentId: first.id, priorCredit: 120 });
    await expect(setPriorCredit(other.ownerId, { studentId: first.id, priorCredit: 1 })).rejects.toMatchObject({ kind: "not_found" });
    const creditUpload = async (lines: (string | number)[][], approval?: string) => {
      const sheet = [["Öğrenci No", "Önceki Kredi"], ...lines].map((row) => row.map((value) => ({ value })));
      const form = new FormData();
      form.set("file", new File([new Uint8Array(await writeExcel(sheet, { sheet: "Önceki Krediler", buffer: true }))], "kredi.xlsx"));
      form.set("options", JSON.stringify({ approval }));
      return form;
    };
    const creditPreview = await importPriorCredits(ownerId, await creditUpload([["101", 120], ["102", 150], ["103", ""]]));
    expect(creditPreview).toMatchObject({ counts: { add: 1, update: 0, same: 1 }, skipped: 1, saved: false });
    await importPriorCredits(ownerId, await creditUpload([["101", 120], ["102", 150], ["103", ""]], creditPreview.approval ?? ""));
    await saveGraduationSettings(ownerId, { required: 160, termMax: 30 });
    const credit = await creditOverview(ownerId);
    expect(credit.settings).toEqual({ required: 160, termMax: 30 });
    expect(credit.students.map((s) => [s.id, s.summary.total, s.summary.failed.length, s.summary.suggested.length])).toEqual([
      [first.id, 120, 1, 1],
      [second.id, 155, 0, 0],
    ]);
    expect(credit.students[1].summary).toMatchObject({ earnedHere: 5, passedCount: 1, remaining: 5 });

    // Veli karnesi: açık lisede hazırlık eki (dersler, resmî sonuç, kredi); başka türde yok
    const [firstReport, secondReport] = await parentReports(ownerId, {}, "2026-12-01", "2026-12-31");
    expect(firstReport.preparation).toMatchObject({ courses: [{ code: "998", status: "untested", official: 30 }], credit: { total: 120, required: 160, remaining: 40, suggested: [{ code: "998" }] } });
    expect(secondReport.preparation).toMatchObject({ courses: [{ status: "ready", official: 72 }], credit: { total: 155, remaining: 5, suggested: [] } });
    expect((await parentReports(other.ownerId, {}, "2026-12-01", "2026-12-31")).every((report) => report.preparation === null)).toBe(true);

    // Resmî sınav: en yakın kurum geneli sınav ve kalan gün; geçmiş, sınıfa bağlı ve başka birimin sınavı sayılmaz
    const group = await createClassroom(ownerId, { name: "Grup A" });
    await createEvent(ownerId, { title: "Geçen dönem sınavı", kind: "OFFICIAL_EXAM", startDate: "2026-06-01", endDate: "2026-06-02" });
    await createEvent(ownerId, { title: "Grup sınavı", kind: "OFFICIAL_EXAM", startDate: "2026-12-20", classroomId: group.id });
    await createEvent(ownerId, { title: "Toplantı", kind: "MEETING", startDate: "2026-12-18" });
    await createEvent(ownerId, { title: "1. dönem sınavı", kind: "OFFICIAL_EXAM", startDate: "2026-12-26", endDate: "2026-12-27" });
    await createEvent(other.ownerId, { title: "Başka sınav", kind: "OFFICIAL_EXAM", startDate: "2026-12-16" });
    expect(await nextOfficialExam(ownerId, "2026-12-15")).toMatchObject({ title: "1. dönem sınavı", days: 11 });
    expect(await nextOfficialExam(ownerId, "2026-12-27")).toMatchObject({ title: "1. dönem sınavı", days: 0 });
    expect(await nextOfficialExam(ownerId, "2026-12-28")).toBeNull();
  });

  it("Açık lise: taslak sürümü korunur, deneme oluşunca taslak kapanır, kişisel deneme silinmez ama arşivlenip kopyalanır", async () => {
    const { ownerId, academicYearId } = await institution("Açık Lise Taslakları", "OPEN_HIGH_SCHOOL", { periodCourses: false });
    const other = await institution("Taslağı Görmeyen Kurum");
    expect(await hasCapability(ownerId, "periodCourses")).toBe(false);
    await expect(requireCapability(ownerId, "periodCourses")).rejects.toMatchObject({ kind: "forbidden" });
    await prisma.institution.update({ where: { id: ownerId }, data: { features: JSON.stringify({ periodCourses: true }) } });
    await expect(requireCapability(ownerId, "periodCourses")).resolves.toBeUndefined();

    const first = await student(ownerId, "201", "Can");
    const second = await student(ownerId, "202", "Ece");
    const math = await createSubject(ownerId, { name: "Matematik 1", code: "998" });
    const biology = await createSubject(ownerId, { name: "Biyoloji 1", code: "441" });
    const rows: CourseRow[] = [
      ["201", "Can Test", "998", math.name, 5, 1, 1],
      ["202", "Ece Test", "441", biology.name, 2, 1, 1],
    ];
    const roster = await importPeriodCourses(ownerId, await rosterUpload(rows, academicYearId));
    await importPeriodCourses(ownerId, await rosterUpload(rows, academicYearId, { approval: roster.approval ?? "" }));
    const { ids: [mathItem, secondMath] } = await createWrittenItems(ownerId, [
      question(math.name, "İki kere iki kaçtır?", "B"), question(math.name, "Üç eksi bir kaçtır?", "B"),
    ], [null, null]);

    const data = {
      name: "Ara deneme", date: schoolDay, academicYearId, term: 1, choices: 4, studentIds: [first.id, second.id],
      sets: [{ subjectId: math.id, items: [mathItem] }], excluded: [{ subjectId: biology.id, items: [] }],
    };
    const created = await savePeriodExamDraft(ownerId, { data });
    expect(created).toMatchObject({ revision: 1, data: { name: "Ara deneme", sets: [{ items: [mathItem] }] } });
    const ref = { id: created.id, revision: created.revision };
    const saved = await savePeriodExamDraft(ownerId, { draft: ref, data: { ...data, sets: [{ subjectId: math.id, items: [secondMath, mathItem] }] } });
    expect(saved).toMatchObject({ revision: 2, data: { sets: [{ items: [secondMath, mathItem] }] } });
    await expect(savePeriodExamDraft(ownerId, { draft: ref, data })).rejects.toMatchObject({ kind: "conflict" });
    await expect(deletePeriodExamDraft(ownerId, ref)).rejects.toMatchObject({ kind: "conflict" });
    expect(await findPeriodExamDraft(other.ownerId, created.id)).toBeNull();
    await expect(savePeriodExamDraft(other.ownerId, { draft: { id: created.id, revision: 2 }, data })).rejects.toMatchObject({ kind: "not_found" });
    expect((await listPeriodExamDrafts(ownerId)).map(({ id }) => id)).toEqual([created.id]);

    const setup = { ...data, sets: saved.data.sets };
    const preview = await previewPeriodExam(ownerId, setup);
    const stale = { ...setup, approval: preview.approval, requestId: preview.requestId, draft: ref };
    await expect(createPeriodExam(ownerId, stale)).rejects.toMatchObject({ kind: "conflict" });
    expect(await listExams(ownerId)).toEqual([]);
    const { id } = await createPeriodExam(ownerId, { ...stale, draft: { id: created.id, revision: 2 } });
    expect(await listPeriodExamDrafts(ownerId)).toEqual([]);
    expect((await listExams(ownerId))[0]).toMatchObject({ id, resultCount: 0, personalization: { booklets: 1, results: 0, archived: false } });

    const { ids: [fresh] } = await createWrittenItems(ownerId, [question(math.name, "Beş artı beş kaçtır?", "C")], [null]);
    const candidates = (input: Record<string, string>) => periodExamCandidates(ownerId, { subject: math.id, page: "1", ...input })
      .then(({ items }) => items.map((item) => item.id).sort());
    expect(await candidates({ usage: "used" })).toEqual([mathItem, secondMath].sort());
    expect(await candidates({ usage: "unused" })).toEqual([fresh]);
    expect(await candidates({ q: "iki KERE" })).toEqual([mathItem]);
    expect(await candidates({ q: fresh })).toEqual([fresh]);
    expect(await periodExamQuestions(ownerId, [secondMath])).toMatchObject([{ id: secondMath, uses: 1, lastUse: { name: "Ara deneme" } }]);
    expect(await periodExamQuestions(other.ownerId, [secondMath])).toEqual([]);

    await expect(deleteExam(ownerId, id)).rejects.toMatchObject({ kind: "conflict" });
    await expect(deleteExam(other.ownerId, id)).rejects.toMatchObject({ kind: "not_found" });
    await expect(updatePeriodExamDetails(other.ownerId, id, { action: "archive", archived: true })).rejects.toMatchObject({ kind: "not_found" });
    await updatePeriodExamDetails(ownerId, id, { action: "details", name: "Ara deneme (düzeltildi)", date: "2026-12-16" });
    await updatePeriodExamDetails(ownerId, id, { action: "archive", archived: true });
    expect((await listExams(ownerId))[0]).toMatchObject({ name: "Ara deneme (düzeltildi)", personalization: { archived: true } });
    expect(await findPeriodExam(ownerId, id)).toMatchObject({ archivedAt: expect.any(Date) });
    await updatePeriodExamDetails(ownerId, id, { action: "archive", archived: false });
    expect((await listExams(ownerId))[0].personalization).toMatchObject({ archived: false });

    const copy = await copyPeriodExamToDraft(ownerId, id);
    expect(copy.data).toMatchObject({
      name: "Ara deneme (düzeltildi) (kopya)", academicYearId, term: 1, studentIds: [first.id, second.id],
      sets: [{ subjectId: math.id, items: [secondMath, mathItem] }],
    });
    await expect(copyPeriodExamToDraft(other.ownerId, id)).rejects.toMatchObject({ kind: "not_found" });
  });

  it("Ortaokul: 6. sınıfın yıllık planı ve ödevi ile 8. sınıfın LGS sonucu doğru düzeyde görünür", async () => {
    const { ownerId } = await institution("Ortaokul", "MIDDLE_SCHOOL");
    const sixth = await createClassroom(ownerId, { name: "6-A", level: "6" });
    const eighth = await createClassroom(ownerId, { name: "8-A", level: "8" });
    const younger = await student(ownerId, "101", "Deniz", sixth.id);
    const older = await student(ownerId, "102", "Güneş", eighth.id);
    const subject = "Matematik";
    const topic = "Veri Analizi";
    await storeCurriculumSet(ownerId, { subject, grade: "6", rows: [{ topic, code: "MAT.6.1", weeks: 1 }] });
    await storeCurriculumSet(ownerId, { subject, grade: "8", rows: [{ topic, code: "MAT.8.1", weeks: 1 }] });
    const sixthCourse = await createCourse(ownerId, { classroomId: sixth.id, name: subject, kind: "SCHOOL" });
    const eighthCourse = await createCourse(ownerId, { classroomId: eighth.id, name: subject, kind: "SCHOOL" });
    const plan = await createPlan(ownerId, {
      classroomId: sixth.id, subject, year: academicYear.year, startDate: academicYear.startsOn, source: `${topic} | 1`,
    });
    const item = (await findPlan(ownerId, plan.id))?.items[0];
    if (!item) throw new Error("6. sınıf plan konusu bulunamadı.");
    await setTopicDone(ownerId, item.id, { done: true, date: schoolDay });
    const homework = await createHomework(ownerId, { classroomId: sixth.id, subject: sixthCourse.name, title: "Veri çalışması", dueDate: schoolDay });
    await setHomeworkStatuses(ownerId, homework.id, { updates: [{ studentId: younger.id, status: "DONE" }] });

    const { ids } = await createWrittenItems(ownerId, [
      question(subject, "Grafikteki sütunların en kısası hangisidir?", "A", { grade: "8", topic }),
      question(subject, "Verilen değerlerin ortalaması kaçtır?", "B", { grade: "8", topic }),
    ], [null, null]);
    const { id: examId } = await createExamFromBank(ownerId, {
      name: "8. sınıf LGS taraması", type: "LGS", booklets: 1, date: schoolDay, courseId: eighthCourse.id,
      sections: [{ name: subject, items: ids }],
    });
    await importResults(ownerId, examId, { rows: [{ studentNo: "102", booklet: "A", answers: "AA" }], source: "MANUAL" });

    const sixthTracking = await curriculumTracking(ownerId, subject, "6");
    const eighthTracking = await curriculumTracking(ownerId, subject, "8");
    expect(sixthTracking.rows).toMatchObject([{ code: "MAT.6.1", plan: { done: 1 }, bank: 0 }]);
    expect(eighthTracking.rows).toMatchObject([{ code: "MAT.8.1", plan: { done: 0 }, bank: 2, exam: { questions: 2, total: 2, rate: 50 } }]);
    const youngerOverview = await studentOverview(ownerId, younger.id);
    expect(youngerOverview.homework.counts.DONE).toBe(1);
    expect(youngerOverview.results).toHaveLength(0);
    expect((await studentOverview(ownerId, older.id)).results).toMatchObject([{ examId, totalNet: 0.67 }]);
  });

  it("Yanlışlardan çalışma kağıdı: aynı soru yeniden kullanılır; arşivdeki, onay bekleyen ve silinmiş soru kullanılamaz", async () => {
    const { ownerId } = await institution("Tekrar Kağıdı");
    const room = await createClassroom(ownerId, { name: "9-A", level: "9" });
    await student(ownerId, "101", "Arda", room.id);
    const subject = "Matematik";
    await storeCurriculumSet(ownerId, { subject, grade: "9", rows: [{ topic: "Kümeler", weeks: 1 }] });
    const course = await createCourse(ownerId, { classroomId: room.id, name: subject, kind: "SCHOOL" });
    const { ids } = await createWrittenItems(ownerId, [
      question(subject, "Boş kümenin eleman sayısı kaçtır?", "A", { grade: "9" }),
      question(subject, "Bir üçgenin iç açıları toplamı nedir?", "A", { grade: "9" }),
      question(subject, "En küçük asal sayı hangisidir?", "A", { grade: "9" }),
      question(subject, "Dairenin çevresi nasıl hesaplanır?", "A", { grade: "9" }),
      question(subject, "Hangi kesir yarıma eşittir?", "A", { grade: "9" }),
    ], [null, null, null, null, null]);
    const { id: examId } = await createExamFromBank(ownerId, {
      name: "Tarama", type: "SERBEST", booklets: 1, date: schoolDay, courseId: course.id, sections: [{ name: subject, items: ids }],
    });
    // İlk dört soru yanlış, sonuncusu doğru
    await importResults(ownerId, examId, { rows: [{ studentNo: "101", booklet: "A", answers: "BBBBA" }], source: "MANUAL" });
    await prisma.questionItem.update({ where: { id: ids[1] }, data: { archivedAt: new Date() } });
    await prisma.questionItem.update({ where: { id: ids[2] }, data: { needsReview: true } });
    await prisma.questionItem.delete({ where: { id: ids[3] } });

    const data = await practiceSuggestions(ownerId, examId);
    expect(data?.items.map((i) => [i.id, i.blocked])).toEqual([[ids[0], null], [ids[1], "archived"], [ids[2], "pending"], [ids[3], "missing"]]);
    await expect(createExamFromBank(ownerId, {
      name: "Tarama · tekrar", type: "SERBEST", purpose: "WORKSHEET", booklets: 1, date: schoolDay, courseId: course.id, sections: [{ name: subject, items: [ids[0]] }],
    })).resolves.toMatchObject({ id: expect.any(String) });
  });

  it("Yanlışlardan tekrar: aynı kazanım ve aynı konu adaylarını (kesilmiş soru dahil) gruplar, çift oluşturma atomiktir", async () => {
    const { ownerId } = await institution("Konu Bazlı Tekrar");
    const room = await createClassroom(ownerId, { name: "9-C", level: "Seviye-2" });
    await createStudent(ownerId, { firstName: "Salih", lastName: "Kaya", studentNo: "202", classroomId: room.id });
    const ilmihal = "İlmihal";
    const tecvid = "Tecvid";
    const course = await createCourse(ownerId, { classroomId: room.id, name: ilmihal, kind: "RELIGIOUS" });
    const outcome = await prisma.curriculumTopic.create({
      data: { ownerId, subject: ilmihal, grade: "Seviye-2", unit: "İbadet", topic: "Abdest", code: "ILM.1", outcome: "Abdestin farzları", order: 0 },
    });

    const { ids } = await createWrittenItems(ownerId, [
      question(ilmihal, "Hicret hangi yılda gerçekleşmiştir?", "B", { grade: "Seviye-2", topic: "Sualler tekrarı" }),
      question(ilmihal, "İki duanın okunduğu zamanlar hangisidir?", "A", { grade: "Seviye-2", topic: "Sualler tekrarı" }),
      question(ilmihal, "Aşağıdakilerden hangisi namazın şartıdır?", "C", { grade: "Seviye-2", topic: "Sualler tekrarı" }),
      question(tecvid, "Kıraat imamımız aşağıdakilerden hangisidir?", "D", { grade: "Seviye-2", topic: "Medd-i muttasıl" }),
      question(tecvid, "Medd-i muttasılın hükmü nedir?", "A", { grade: "Seviye-2", topic: "Başka başlık" }),
    ], [null, null, null, null, null]);
    await prisma.questionItem.updateMany({ where: { id: { in: [ids[3], ids[4]] } }, data: { curriculumTopicId: outcome.id } });

    // Kesilmiş (metni olmayan) aynı konulu aday havuza eklenir
    const cutCandidate = await prisma.questionItem.create({
      data: {
        ownerId,
        subject: ilmihal,
        subjectId: (await prisma.questionItem.findUniqueOrThrow({ where: { id: ids[0] }, select: { subjectId: true } })).subjectId,
        topic: "sualler tekrarı",
        grade: "Seviye-2",
        type: "MC",
        answer: "B",
        content: "",
        transcript: "",
        imageKey: "cut/test.png",
        difficulty: 2,
      },
    });
    const openQuestion = await createWrittenItems(ownerId, [
      { subject: ilmihal, grade: "Seviye-2", topic: "Sualler tekrarı", type: "OPEN", stem: "Kısaca açıklayınız.", answer: "Örnek cevap", difficulty: 2 },
    ], [null]);

    // Denemede ilk 2 İlmihal + 1 Tecvid sorusu sorulur ve üçü de yanlış yapılır (doğru cevaplar: B, A, D)
    const { id: examId } = await createExamFromBank(ownerId, {
      name: "Seviye 2 Deneme",
      type: "SERBEST",
      booklets: 1,
      date: schoolDay,
      courseId: course.id,
      sections: [
        { name: ilmihal, items: [ids[0], ids[1]] },
        { name: tecvid, items: [ids[3]] },
      ],
    });
    await importResults(ownerId, examId, { rows: [{ studentNo: "202", booklet: "A", answers: "ACA" }], source: "MANUAL" });

    const data = await practiceSuggestions(ownerId, examId);
    expect(data).not.toBeNull();
    const groups = data?.groups ?? [];
    // 3 yanlış soru 2 konu grubunda toplanır: İlmihal (2 yanlış) ve Tecvid (1 yanlış)
    expect(groups).toHaveLength(2);
    const ilmGroup = groups.find((g) => g.section === ilmihal);
    expect(ilmGroup?.wrongs.map((w) => w.id)).toEqual([ids[0], ids[1]]);
    expect(ilmGroup?.wrongs.map((w) => w.no)).toEqual([1, 2]);
    expect(ilmGroup?.candidates.map((c) => c.id)).toContain(ids[2]);
    expect(ilmGroup?.candidates.map((c) => c.id)).toContain(cutCandidate.id);
    // Denemede zaten sorulanlar önerilmez
    expect(ilmGroup?.candidates.map((c) => c.id)).not.toContain(ids[0]);
    expect(ilmGroup?.candidates.map((c) => c.id)).not.toContain(ids[1]);
    expect(ilmGroup?.candidates.find((c) => c.id === cutCandidate.id)?.match).toBe("topic");

    const tecGroup = groups.find((g) => g.section === tecvid);
    expect(tecGroup?.wrongs[0]?.no).toBe(3);
    expect(tecGroup?.candidates.find((c) => c.id === ids[4])?.match).toBe("outcome");

    // Geçersiz deneme (açık uçlu soru) → çalışma kağıdı da dahil hiçbir kayıt oluşturulmaz
    const beforeCount = await prisma.exam.count({ where: { ownerId } });
    await expect(createPracticeBundle(ownerId, {
      date: schoolDay,
      courseId: course.id,
      worksheet: { name: "ÇK", sections: [{ name: ilmihal, items: [ids[0]] }] },
      exam: { name: "Deneme", type: "SERBEST", booklets: 1, sections: [{ name: ilmihal, items: [openQuestion.ids[0]] }] },
    })).rejects.toMatchObject({ kind: "invalid" });
    expect(await prisma.exam.count({ where: { ownerId } })).toBe(beforeCount);

    // Geçerli çift oluşturma → çalışma kağıdı ve deneme tek işlemde yazılır
    const bundle = await createPracticeBundle(ownerId, {
      date: schoolDay,
      courseId: course.id,
      worksheet: { name: "Çalışma kağıdı", sections: [{ name: ilmihal, items: [ids[0], openQuestion.ids[0]] }, { name: tecvid, items: [ids[3]] }] },
      exam: { name: "Tekrar denemesi", type: "SERBEST", booklets: 2, sections: [{ name: ilmihal, items: [ids[2]] }, { name: tecvid, items: [ids[4]] }] },
    });
    expect(bundle.worksheet.id).toBeTruthy();
    expect(bundle.exam.id).toBeTruthy();
    expect(await prisma.exam.count({ where: { ownerId } })).toBe(beforeCount + 2);
    const savedWs = await getExam(ownerId, bundle.worksheet.id);
    const savedEx = await getExam(ownerId, bundle.exam.id);
    expect(savedWs?.purpose).toBe("WORKSHEET");
    expect(savedWs?.secs.map((s) => s.name)).toEqual([ilmihal, tecvid]);
    expect(savedEx?.purpose).toBe("EXAM");
    expect(savedEx?.letters).toEqual(["A", "B"]);
  });

  it("Plan dışı konu: planda varsa işlendi sayılır, yoksa ayrı tutulur; plan düzenlenince kalır, ilerlemeye girmez, veli raporunda görünür", async () => {
    const { ownerId } = await institution("Plan Dışı");
    const other = await institution("Başka Birim");
    const room = await createClassroom(ownerId, { name: "9-A", level: "9" });
    const teacher = await createTeacher(ownerId, { name: "Ders Öğretmeni" });
    const stranger = await createTeacher(ownerId, { name: "Başka Öğretmen" });
    const course = await createCourse(ownerId, { classroomId: room.id, name: "Fıkıh", kind: "RELIGIOUS", teacherId: teacher.id });
    const source = ["Bir", "İki", "Üç", "Dört", "Beş", "Altı", "Namazın vacipleri"].map((t) => `${t} | 1`).join("\n");
    const plan = await createPlan(ownerId, { classroomId: room.id, subject: "Fıkıh", year: academicYear.year, startDate: academicYear.startsOn, source });
    const lesson = { classroomId: room.id, subject: "Fıkıh", date: schoolDay, sessionId: null };
    const as = { teacherId: teacher.id };

    // Kartta görünmeyen plan konusu: yazım farkına rağmen planda işlendi olur
    expect((await topicsForLesson(ownerId, room.id, "Fıkıh", schoolDay)).others.map((o) => o.topic)).toEqual(["Altı", "Namazın vacipleri"]);
    await expect(addLessonTopic(ownerId, { ...lesson, topic: "namazın vacipleri" }, as)).resolves.toMatchObject({ planned: true });
    const extra = await addLessonTopic(ownerId, { ...lesson, topic: "Abdestin farzları" }, as);
    expect(extra.planned).toBe(false);
    await expect(addLessonTopic(ownerId, { ...lesson, topic: "abdestin farzları" }, as)).resolves.toEqual(extra);

    // Yetki: dersi vermeyen öğretmen ve başka birim ne yazar ne siler
    await expect(addLessonTopic(ownerId, { ...lesson, topic: "Gusül" }, { teacherId: stranger.id })).rejects.toMatchObject({ kind: "not_found" });
    await expect(addLessonTopic(other.ownerId, { ...lesson, topic: "Gusül" })).rejects.toMatchObject({ kind: "not_found" });
    await expect(deleteExtraTopic(ownerId, extra.id, { teacherId: stranger.id })).rejects.toMatchObject({ kind: "not_found" });
    await expect(deleteExtraTopic(other.ownerId, extra.id)).rejects.toMatchObject({ kind: "not_found" });

    await updatePlan(ownerId, plan.id, { source: `${source}\nSekiz | 1` });
    expect((await findPlan(ownerId, plan.id))?.items.filter((i) => i.doneDate).map((i) => i.topic)).toEqual(["Namazın vacipleri"]);
    expect((await topicsForLesson(ownerId, room.id, "Fıkıh", schoolDay)).extras).toEqual([{ id: extra.id, topic: "Abdestin farzları" }]);
    const [report] = await classTopicsForPeriod(ownerId, room.id, schoolDay, schoolDay);
    expect(report.done.map((d) => d.topic).sort()).toEqual(["Abdestin farzları", "Namazın vacipleri"]);

    // Ders katalogda başka derse çevrilince konu da taşınır
    await changeClassCourse(ownerId, course.id, { name: "İlmihal", kind: "RELIGIOUS", teacherId: teacher.id });
    expect((await topicsForLesson(ownerId, room.id, "İlmihal", schoolDay)).extras).toHaveLength(1);
    await deleteExtraTopic(ownerId, extra.id, as);
    expect((await topicsForLesson(ownerId, room.id, "İlmihal", schoolDay)).extras).toEqual([]);

    // Planı olmayan ders: konu yine yazılır ve sınıfın geçmişi sayılır
    const planless = await createClassroom(ownerId, { name: "9-B", level: "9" });
    await addLessonTopic(ownerId, { classroomId: planless.id, subject: "Siyer", date: schoolDay, topic: "Hicret" });
    await expect(topicsForLesson(ownerId, planless.id, "Siyer", schoolDay)).resolves.toMatchObject({ planId: null, items: [], extras: [{ topic: "Hicret" }] });
    await expect(removeClassroom(ownerId, planless.id)).resolves.toMatchObject({ archived: true });
  });

  it("Dönemler (devreler): yıl içinde, çakışmadan; kimliğiyle güncellenir, listede olmayan silinir; başka birim yazamaz", async () => {
    const { ownerId, academicYearId } = await institution("Dahili Devreler", "INTERNAL_COURSES");
    const other = await institution("Devre Görmeyen Kurum");
    await expect(saveAcademicTerms(ownerId, academicYearId, { terms: [{ name: "Dışarıda", startsOn: "2026-08-01", endsOn: "2026-10-01" }] })).rejects.toMatchObject({ kind: "invalid" });
    await expect(saveAcademicTerms(ownerId, academicYearId, { terms: [
      { name: "1. devre", startsOn: "2026-09-07", endsOn: "2027-01-22" }, { name: "2. devre", startsOn: "2027-01-22", endsOn: "2027-06-25" },
    ] })).rejects.toMatchObject({ kind: "invalid" });
    const saved = await saveAcademicTerms(ownerId, academicYearId, { terms: [
      { name: "2. devre", startsOn: "2027-02-08", endsOn: "2027-06-25" }, { name: "1. devre", startsOn: "2026-09-07", endsOn: "2027-01-22" },
    ] });
    expect(saved.map((t) => t.name)).toEqual(["1. devre", "2. devre"]);
    expect(await academicTermOn(ownerId, "2027-03-01")).toMatchObject({ name: "2. devre" });
    expect(await academicTermOn(ownerId, "2027-02-01")).toBeNull();
    expect(await academicTermOn(other.ownerId, "2027-03-01")).toBeNull();
    const updated = await saveAcademicTerms(ownerId, academicYearId, { terms: [{ id: saved[0].id, name: "Birinci devre", startsOn: "2026-09-07", endsOn: "2027-01-22" }] });
    expect(updated).toMatchObject([{ id: saved[0].id, name: "Birinci devre" }]);
    await expect(saveAcademicTerms(other.ownerId, academicYearId, { terms: [] })).rejects.toMatchObject({ kind: "not_found" });
  });

  it("Ezber çizelgesi: teslimi geçmiş, verilmemiş parça gecikmiştir; geç verilince gecikme kalkar; başka birimde görünmez", async () => {
    const { ownerId } = await institution("Dahili Ezber", "INTERNAL_COURSES");
    const other = await institution("Ezber Görmeyen Kurum");
    const group = await createClassroom(ownerId, { name: "Seviye 2" });
    const ali = await student(ownerId, "201", "Ali", group.id);
    const veli = await student(ownerId, "202", "Veli", group.id);
    const course = await createCourse(ownerId, { classroomId: group.id, name: "Kur’an-ı Kerîm", kind: "RELIGIOUS" });
    await expect(createHomework(ownerId, { kind: "OTHER", classroomId: group.id, subject: course.name, title: "X", dueDate: schoolDay })).rejects.toMatchObject({ kind: "invalid" });
    const later = await createHomework(ownerId, { kind: "MEMORIZATION", classroomId: group.id, subject: course.name, title: "Mülk 11–20", dueDate: "2026-12-18" });
    const past = await createHomework(ownerId, { kind: "MEMORIZATION", classroomId: group.id, subject: course.name, title: "Mülk 1–10", dueDate: "2026-12-10" });
    await createHomework(ownerId, { classroomId: group.id, subject: course.name, title: "Sıradan ödev", dueDate: "2026-12-10" });
    await setHomeworkStatuses(ownerId, past.id, { updates: [{ studentId: ali.id, status: "NOT_DONE" }, { studentId: veli.id, status: "DONE" }] });
    await setHomeworkStatuses(ownerId, later.id, { updates: [{ studentId: ali.id, status: "PARTIAL" }] });

    const sheet = await memorizationSheet(ownerId, group.id, schoolDay);
    expect(sheet.parts.map((p) => p.title)).toEqual(["Mülk 1–10", "Mülk 11–20"]);
    expect(sheet.students.map((st) => [st.name, st.cells, st.debts])).toEqual([
      ["Ali Test", ["NOT_DONE", "PARTIAL"], 1],
      ["Veli Test", ["DONE", "PENDING"], 0],
    ]);
    expect(await memorizationDebts(ownerId, schoolDay)).toMatchObject([{ id: ali.id, parts: [{ title: "Mülk 1–10", status: "NOT_DONE" }] }]);
    expect(await memorizationDebts(other.ownerId, schoolDay)).toEqual([]);
    expect((await memorizationSheet(other.ownerId, group.id, schoolDay)).parts).toEqual([]);

    await setHomeworkStatuses(ownerId, past.id, { updates: [{ studentId: ali.id, status: "DONE" }] });
    expect(await memorizationDebts(ownerId, schoolDay)).toEqual([]);
    // Teslim günü geçince eksik parça da gecikmiş olur
    expect(await memorizationDebts(ownerId, "2026-12-19")).toMatchObject([{ id: ali.id, parts: [{ title: "Mülk 11–20", status: "PARTIAL" }] }]);
  });

  it("Devre karnesi ve seviye geçişi: devre kayıtları karneye girer, öneri karara, karar yeni yılın grubuna gider", async () => {
    const { ownerId, academicYearId } = await institution("Dahili Karne", "INTERNAL_COURSES");
    const other = await institution("Karne Görmeyen Kurum");
    const [term] = await saveAcademicTerms(ownerId, academicYearId, { terms: [{ name: "1. devre", startsOn: "2026-09-07", endsOn: "2027-01-22" }] });
    const group = await createClassroom(ownerId, { name: "SEVİYE-1" });
    const good = await student(ownerId, "301", "Zeynep", group.id);
    const weak = await student(ownerId, "302", "Kerem", group.id);
    const teacher = await createTeacher(ownerId, { name: "Grup Hocası" });
    const course = await createCourse(ownerId, { classroomId: group.id, name: "Kur’an-ı Kerîm", kind: "RELIGIOUS", teacherId: teacher.id });
    // Öğrenciler bugün gruba girdi; iki ders saati bugün
    for (const [startTime, endTime, weakStatus] of [["09:00", "09:45", "ABSENT"], ["10:00", "10:45", "PRESENT"]]) {
      const [slotId] = await createSlots(ownerId, { classroomId: group.id, courseId: course.id, teacherId: teacher.id, dayOfWeek: 1, startTime, endTime });
      await takeAttendance(ownerId, { date: schoolDay, slotId, statuses: { [good.id]: "PRESENT", [weak.id]: weakStatus } });
    }
    const rubric = await createRubric(ownerId, { name: "Okuma", criteria: [{ name: "Okuma", max: 100 }] });
    const oral = await createAssessment(ownerId, { courseId: course.id, rubricId: rubric.id, date: "2026-12-01", type: "ORAL" });
    await saveScore(ownerId, oral.id, { studentId: good.id, scores: [90] });
    await saveScore(ownerId, oral.id, { studentId: weak.id, scores: [40] });
    const part = await createHomework(ownerId, { kind: "MEMORIZATION", classroomId: group.id, subject: course.name, title: "Fatiha", dueDate: "2026-12-02" });
    await setHomeworkStatuses(ownerId, part.id, { updates: [{ studentId: good.id, status: "DONE" }, { studentId: weak.id, status: "NOT_DONE" }] });

    await saveTermReportNote(ownerId, { termId: term.id, studentId: good.id, conduct: "VERY_GOOD", comment: "Gayretli." });
    await expect(saveTermReportNote(other.ownerId, { termId: term.id, studentId: good.id, conduct: "GOOD" })).rejects.toMatchObject({ kind: "not_found" });
    const report = await termReport(ownerId, group.id, term.id, schoolDay);
    const kerem = report.students.find((s) => s.id === weak.id);
    expect(report.students.find((s) => s.id === good.id)).toMatchObject({
      conduct: "VERY_GOOD", comment: "Gayretli.", attendance: { total: 2, rate: 100 }, oral: { average: 90 }, memorization: { done: 1, rate: 100 },
    });
    expect(kerem).toMatchObject({ attendance: { rate: 50 }, oral: { average: 40, courses: [{ name: course.name, count: 1 }] }, memorization: { debts: 1, rate: 0 } });

    const list = await promotionList(ownerId, group.id, schoolDay);
    expect(list?.students.map((s) => [s.name, s.suggestion])).toEqual([["Kerem Test", "REPEAT"], ["Zeynep Test", "PASS"]]);
    expect(list?.students[0].reasons).toEqual(["Devam %50 (en az %80)", "Şifâhî 40 (en az 60)", "Ezber %0 (en az %70)"]);
    await saveLevelDecisions(ownerId, academicYearId, { decisions: [{ studentId: good.id, decision: "PASS", suggested: "PASS" }, { studentId: weak.id, decision: "REPEAT" }] });
    await expect(saveLevelDecisions(other.ownerId, academicYearId, { decisions: [{ studentId: good.id, decision: "PASS" }] })).rejects.toMatchObject({ kind: "not_found" });

    expect(await promotionPlacement(ownerId, [good.id, weak.id])).toBeNull();
    const next = await createAcademicYear(ownerId, { year: 2027, startsOn: "2027-09-06", endsOn: "2028-06-23" });
    const same = await createClassroom(ownerId, { name: "SEVİYE-1", academicYearId: next.id });
    const upper = await createClassroom(ownerId, { name: "SEVİYE-2", academicYearId: next.id });
    const placement = await promotionPlacement(ownerId, [good.id, weak.id]);
    expect(Object.fromEntries((placement?.students ?? []).map((s) => [s.id, s.classroomId]))).toEqual({ [good.id]: upper.id, [weak.id]: same.id });
    const undecided = await student(ownerId, "303", "Ece", group.id);
    await expect(placePromotedStudents(ownerId, { targetId: next.id, students: [{ id: undecided.id, classroomId: upper.id }] })).rejects.toMatchObject({ kind: "invalid" });
    await placePromotedStudents(ownerId, { targetId: next.id, students: [{ id: good.id, classroomId: upper.id }, { id: weak.id, classroomId: same.id }] });
    const placed = await prisma.studentPlacement.findMany({ where: { classroom: { academicYearId: next.id } }, select: { studentId: true, classroomId: true, kind: true } });
    expect(placed).toEqual(expect.arrayContaining([
      { studentId: good.id, classroomId: upper.id, kind: "MAIN" }, { studentId: weak.id, classroomId: same.id, kind: "MAIN" },
    ]));
  });

  it("Yazılı sonuç aktarımı: önizleme onay ister, gruptaki öğrenciye puan ve gelmedi yazılır, aynı yazılı iki kez açılmaz", async () => {
    const { ownerId } = await institution("Tahriri Aktarım", "INTERNAL_COURSES");
    const group = await createClassroom(ownerId, { name: "Seviye 2" });
    const a = await student(ownerId, "401", "Ali", group.id);
    const b = await student(ownerId, "402", "Banu", group.id);
    await student(ownerId, "499", "Başka");
    const course = await createCourse(ownerId, { classroomId: group.id, name: "Akaid", kind: "RELIGIOUS" });
    const sheet = [["Öğrenci No", "Ad Soyad", "Puan"], ["401", "Ali", 150], ["0402", "Banu", "G"], ["499", "Başka", 90], ["", "", ""]]
      .map((row) => row.map((value) => ({ value })));
    const buffer = await writeExcel(sheet, { sheet: "Yazılı Sonuçlar", buffer: true });
    const upload = (options: Record<string, unknown>) => {
      const form = new FormData();
      form.set("file", new File([new Uint8Array(buffer)], "tahriri.xlsx"));
      form.set("options", JSON.stringify({ courseId: course.id, date: "2026-12-12", title: "Türkiye geneli tahriri", maxScore: 200, ...options }));
      return form;
    };
    const preview = await importWrittenResults(ownerId, upload({}));
    expect(preview).toMatchObject({ saved: false, counts: { scored: 1, absent: 1 }, issues: [{ blocking: false, message: expect.stringMatching(/499/) }] });
    const done = await importWrittenResults(ownerId, upload({ approval: preview.approval }));
    expect(done.saved).toBe(true);
    const scores = await prisma.assessmentScore.findMany({ where: { assessmentId: done.assessmentId ?? "" }, select: { studentId: true, percent: true, absent: true } });
    expect(scores).toEqual(expect.arrayContaining([{ studentId: a.id, percent: 75, absent: false }, { studentId: b.id, percent: null, absent: true }]));
    const again = await importWrittenResults(ownerId, upload({}));
    expect(again.approval).toBeNull();
    expect(again.issues.some((i) => i.blocking)).toBe(true);
  });

  it("Okul notları ve devamsızlığı: elle ve Excel'den girilir, boş hücre notu silmez; risk ve devamsızlık uyarısı yıllık hesaplanır", async () => {
    const { ownerId, academicYearId } = await institution("Okul Kayıtları");
    const other = await institution("Okul Kaydı Görmeyen");
    const [first, second] = await saveAcademicTerms(ownerId, academicYearId, { terms: [
      { name: "1. dönem", startsOn: "2026-09-07", endsOn: "2027-01-22" }, { name: "2. dönem", startsOn: "2027-02-08", endsOn: "2027-06-25" },
    ] });
    const classA = await createClassroom(ownerId, { name: "10-A" });
    const a = await student(ownerId, "501", "Ali", classA.id);
    const b = await student(ownerId, "502", "Banu", classA.id);
    const names = ["Matematik", "Fizik", "Kimya", "Biyoloji", "Tarih"];
    for (const name of names) await createCourse(ownerId, { classroomId: classA.id, name, kind: "SCHOOL" });
    await createCourse(ownerId, { classroomId: classA.id, name: "Etüt", kind: "STUDY" });
    const sheet = await schoolGradeSheet(ownerId, classA.id, first.id);
    expect(sheet.subjects.map((s) => s.name)).toEqual(["Biyoloji", "Fizik", "Kimya", "Matematik", "Tarih"]);
    const math = sheet.subjects.find((s) => s.name === "Matematik")?.id ?? "";

    await setSchoolGrade(ownerId, { termId: first.id, studentId: a.id, subjectId: math, field: "exam1", value: 40 });
    await expect(setSchoolGrade(ownerId, { termId: first.id, studentId: a.id, subjectId: math, field: "exam1", value: 120 })).rejects.toMatchObject({ kind: "invalid" });
    await expect(setSchoolGrade(other.ownerId, { termId: first.id, studentId: a.id, subjectId: math, field: "exam1", value: 10 })).rejects.toMatchObject({ kind: "not_found" });
    await setSchoolGrade(ownerId, { termId: first.id, studentId: b.id, subjectId: math, field: "perf1", value: 70 });
    await setSchoolGrade(ownerId, { termId: first.id, studentId: b.id, subjectId: math, field: "perf1", value: null });
    expect(await prisma.schoolGrade.count({ where: { studentId: b.id } })).toBe(0);

    // Excel: Ali'nin Matematik 1. yazılısı boş (40 kalmalı), Banu dört derste zayıf; bilinmeyen ders ve numara atlanır
    const header = ["Öğrenci No", "Ad Soyad", "Ders", "1. Yazılı", "2. Yazılı", "1. Performans", "2. Performans"];
    const rows: (string | number)[][] = [header, ["501", "Ali", "Matematik", "", 60, 80, 80]];
    for (const name of names.slice(0, 4)) rows.push(["0502", "Banu", name, 30, 40, 45, ""]);
    rows.push(["502", "Banu", "Tarih", 90, 90, "", ""], ["502", "Banu", "Resim", 50, "", "", ""], ["599", "Yok", "Fizik", 50, "", "", ""]);
    const buffer = await writeExcel(rows.map((r) => r.map((value) => ({ value }))), { sheet: "Okul Notları", buffer: true });
    const upload = (options: Record<string, unknown>) => {
      const form = new FormData();
      form.set("file", new File([new Uint8Array(buffer)], "okul.xlsx"));
      form.set("options", JSON.stringify({ kind: "grades", classroomId: classA.id, termId: first.id, ...options }));
      return form;
    };
    const preview = await importSchoolRecords(ownerId, upload({}));
    expect(preview).toMatchObject({ saved: false, counts: { add: 5, update: 1, same: 0 } });
    expect(preview.issues).toHaveLength(2);
    await expect(importSchoolRecords(ownerId, upload({ approval: "eski" }))).rejects.toMatchObject({ kind: "conflict" });
    expect((await importSchoolRecords(ownerId, upload({ approval: preview.approval }))).saved).toBe(true);
    const ali = (await schoolGradeSheet(ownerId, classA.id, first.id)).students.find((s) => s.id === a.id);
    expect(ali?.grades[math]).toEqual({ exam1: 40, exam2: 60, perf1: 80, perf2: 80 });
    expect((await importSchoolRecords(ownerId, upload({}))).counts).toEqual({ add: 0, update: 0, same: 6 });

    // Devamsızlık: iki dönem toplanır; özürsüz 10'u geçen aşar
    await setSchoolAbsence(ownerId, { termId: first.id, studentId: a.id, excused: 2, unexcused: 6 });
    await setSchoolAbsence(ownerId, { termId: second.id, studentId: a.id, excused: 0, unexcused: 2.5 });
    await expect(setSchoolAbsence(ownerId, { termId: first.id, studentId: b.id, excused: 1.3, unexcused: 0 })).rejects.toMatchObject({ kind: "invalid" });
    const standings = await schoolStandings(ownerId, [a.id, b.id]);
    expect(standings?.standings.get(a.id)).toMatchObject({ absence: { excused: 2, unexcused: 8.5, status: "near" }, risk: "none" });
    expect(standings?.standings.get(b.id)).toMatchObject({ risk: "repeat", weak: ["Biyoloji", "Fizik", "Kimya", "Matematik"] });
    await saveAbsenceLimits(ownerId, { unexcused: 8, total: 30, warnWithin: 2 });
    const watch = await schoolWatchList(ownerId, { includeRisk: true });
    expect(watch?.rows.map((r) => [r.name, r.absence.status, r.risk])).toEqual([["Ali Test", "over", "none"], ["Banu Test", "ok", "repeat"]]);
    expect((await schoolWatchList(ownerId, { includeRisk: false }))?.rows.map((r) => r.name)).toEqual(["Ali Test"]);
    await expect(saveAbsenceLimits(ownerId, { unexcused: 40, total: 30, warnWithin: 2 })).rejects.toMatchObject({ kind: "invalid" });
    const [withRisk] = await parentReports(ownerId, { ids: [b.id] }, "2026-09-07", "2026-12-15", { schoolRisk: true });
    expect(withRisk.school).toMatchObject({ terms: ["1. dönem", "2. dönem"], risk: "repeat", weak: ["Biyoloji", "Fizik", "Kimya", "Matematik"] });
    expect(withRisk.school?.subjects.find((x) => x.name === "Tarih")).toEqual({ name: "Tarih", terms: [90, null], year: 90 });
    const [noRisk] = await parentReports(ownerId, { ids: [a.id] }, "2026-09-07", "2026-12-15");
    expect(noRisk.school).toMatchObject({ risk: "none", weak: [], absence: { unexcused: 8.5, status: "over" } });
  });

  it("Performans görevi ve okul yazılısı: görev Özet'te teslime kalan günle, yazılı kalan günle görünür; takvime türüyle düşer", async () => {
    const { ownerId } = await institution("Okul Takvimi");
    const classA = await createClassroom(ownerId, { name: "11-A" });
    const a = await student(ownerId, "601", "Ali", classA.id);
    await student(ownerId, "602", "Banu", classA.id);
    await createCourse(ownerId, { classroomId: classA.id, name: "Tarih", kind: "SCHOOL" });
    const today = schoolDay;
    const task = await createHomework(ownerId, { classroomId: classA.id, subject: "Tarih", title: "Proje ödevi", dueDate: addDays(today, 5), kind: "PERFORMANCE_TASK" });
    await createHomework(ownerId, { classroomId: classA.id, subject: "Tarih", title: "Okuma", dueDate: addDays(today, 3) });
    await createHomework(ownerId, { classroomId: classA.id, subject: "Tarih", title: "Uzak görev", dueDate: addDays(today, 40), kind: "PERFORMANCE_TASK" });
    await setHomeworkStatuses(ownerId, task.id, { updates: [{ studentId: a.id, status: "DONE" }] });
    expect(await upcomingPerformanceTasks(ownerId, today)).toEqual([expect.objectContaining({ title: "Proje ödevi", days: 5, total: 2, pending: 1 })]);
    await createEvent(ownerId, { kind: "SCHOOL_EXAM", title: "Tarih 1. yazılı", startDate: addDays(today, 4), classroomId: classA.id });
    await createEvent(ownerId, { kind: "SCHOOL_EXAM", title: "Geçmiş yazılı", startDate: addDays(today, -2) });
    expect(await upcomingSchoolExams(ownerId, today)).toEqual([expect.objectContaining({ title: "Tarih 1. yazılı", days: 4, classroom: "11-A" })]);
    const feed = await calendarFeed(ownerId, { from: today, to: addDays(today, 7) });
    expect(feed.map((i) => i.kind)).toEqual(expect.arrayContaining(["PERFORMANS", "ODEV", "SCHOOL_EXAM"]));
  });

  it("Öğrenciye özel ödev: yalnızca seçilene atanır ve işaretlenir; yaklaşanlarda yalnızca onun velisine görünür", async () => {
    const { ownerId } = await institution("Özel Ödev");
    const classA = await createClassroom(ownerId, { name: "9-A" });
    const classB = await createClassroom(ownerId, { name: "9-B" });
    const a = await student(ownerId, "611", "Ali", classA.id);
    const b = await student(ownerId, "612", "Bekir", classA.id);
    const c = await student(ownerId, "613", "Cem", classB.id);
    await createCourse(ownerId, { classroomId: classA.id, name: "Bilişim", kind: "SCHOOL" });
    const teacher = await createTeacher(ownerId, { name: "Başka Öğretmen" });
    const today = ymd();
    const base = { classroomId: classA.id, subject: "Bilişim", dueDate: addDays(today, 5) };
    expect((await homeworkCandidates(ownerId, classA.id, "Bilişim")).map((s) => s.id)).toEqual([a.id, b.id]);
    await expect(homeworkCandidates(ownerId, classA.id, "Bilişim", { teacherId: teacher.id })).rejects.toMatchObject({ kind: "invalid" });
    await expect(createHomework(ownerId, { ...base, title: "Boş", studentIds: [] })).rejects.toMatchObject({ kind: "invalid" });
    await expect(createHomework(ownerId, { ...base, title: "Yanlış sınıf", studentIds: [a.id, c.id] })).rejects.toMatchObject({ kind: "invalid" });

    const poster = await createHomework(ownerId, { ...base, title: "Afiş tasarımı", studentIds: [a.id] });
    await createHomework(ownerId, { ...base, title: "Sınıf ödevi" });
    expect(poster.students).toBe(1);
    // Ödevin verilmediği öğrenciye durum yazılmaz
    await setHomeworkStatuses(ownerId, poster.id, { updates: [{ studentId: a.id, status: "DONE", note: "Taslağı getirdi" }, { studentId: b.id, status: "NOT_DONE" }] });
    const found = await findHomework(ownerId, poster.id);
    expect(found?.assignee).toBe("9-A · Ali Test");
    expect(found?.roster.map((r) => [r.student.id, r.status, r.note])).toEqual([[a.id, "DONE", "Taslağı getirdi"]]);
    expect(Object.fromEntries((await listHomework(ownerId)).map((h) => [h.title, [h.assignee, h.statuses.length]]))).toEqual({ "Afiş tasarımı": ["9-A · Ali Test", 1], "Sınıf ödevi": ["9-A", 2] });

    const reports = await parentReports(ownerId, { ids: [a.id, b.id] }, addDays(today, -7), today);
    const titles = Object.fromEntries(reports.map((r) => [r.student.id, r.upcoming.map((u) => u.title).sort()]));
    expect(titles).toEqual({ [a.id]: ["Bilişim: Afiş tasarımı", "Bilişim: Sınıf ödevi"], [b.id]: ["Bilişim: Sınıf ödevi"] });
    expect(JSON.stringify(reports.map((r) => r.upcoming))).not.toContain("studentIds");

    // Ders isteğe bağlı: dersi olmayan iş katalogda ders açmaz; öğretmen ve ezber parçası derssiz olamaz
    const free = await createHomework(ownerId, { ...base, subject: "", title: "Konu araştırması", studentIds: [b.id] });
    expect(await findHomework(ownerId, free.id)).toMatchObject({ subject: "", subjectId: null });
    expect((await calendarFeed(ownerId, { from: today, to: addDays(today, 7) })).find((i) => i.key === `h:${free.id}`)).toMatchObject({ title: "Konu araştırması", subject: null });
    await updateHomework(ownerId, free.id, { subject: "Bilişim", title: "Konu araştırması", dueDate: base.dueDate });
    expect((await findHomework(ownerId, free.id))?.subjectId).toBeTruthy();
    await expect(createHomework(ownerId, { ...base, subject: "", title: "Derssiz" }, { teacherId: teacher.id })).rejects.toMatchObject({ kind: "invalid" });
  });

  it("Haftalara yayılan ödev: maddeler işaretlenir, seçilenler yeni tarihe geçer, önceki hafta olduğu gibi kalır", async () => {
    const { ownerId } = await institution("Süren Ödev");
    const other = await institution("Başka Süren Ödev");
    const cls = await createClassroom(ownerId, { name: "9-A" });
    const a = await student(ownerId, "621", "Ali", cls.id);
    const b = await student(ownerId, "622", "Bekir", cls.id);
    const c = await student(ownerId, "623", "Cem", cls.id);
    await createCourse(ownerId, { classroomId: cls.id, name: "Bilişim", kind: "SCHOOL" });
    const stranger = { teacherId: (await createTeacher(ownerId, { name: "Başka Öğretmen" })).id };
    const today = ymd();
    const due = addDays(today, 1);
    const { id } = await createHomework(ownerId, { classroomId: cls.id, subject: "Bilişim", title: "Afiş", dueDate: due, items: ["Araştırma", " Taslak "] });
    const first = await findHomework(ownerId, id);
    expect(first?.items.map((i) => i.text)).toEqual(["Araştırma", "Taslak"]);
    expect(first?.rounds).toEqual([]);
    const [research, draft] = first?.items ?? [];

    await setHomeworkCheck(ownerId, id, { itemId: research.id, studentId: a.id, done: true });
    await setHomeworkCheck(ownerId, id, { itemId: research.id, studentId: a.id, done: true });
    for (const item of [research, draft]) await setHomeworkCheck(ownerId, id, { itemId: item.id, studentId: c.id, done: true });
    await setHomeworkStatuses(ownerId, id, { updates: [{ studentId: a.id, status: "DONE" }, { studentId: b.id, status: "PARTIAL" }, { studentId: c.id, status: "DONE" }] });

    // Başka kurum, dersi olmayan öğretmen, geçmiş tarih ve ödevde olmayan öğrenci
    const next = { dueDate: addDays(due, 7), studentIds: [a.id] };
    await expect(continueHomework(other.ownerId, id, next)).rejects.toMatchObject({ kind: "not_found" });
    await expect(continueHomework(ownerId, id, next, stranger)).rejects.toMatchObject({ kind: "not_found" });
    await expect(setHomeworkCheck(ownerId, id, { itemId: draft.id, studentId: a.id, done: true }, stranger)).rejects.toMatchObject({ kind: "not_found" });
    await expect(addHomeworkItem(ownerId, id, { text: "Sızma" }, stranger)).rejects.toMatchObject({ kind: "not_found" });
    await expect(continueHomework(ownerId, id, { ...next, dueDate: due })).rejects.toMatchObject({ kind: "invalid" });
    await expect(continueHomework(ownerId, id, { ...next, studentIds: ["yok"] })).rejects.toMatchObject({ kind: "invalid" });

    const second = await continueHomework(ownerId, id, { ...next, items: ["Sunum"] });
    const later = await continueHomework(ownerId, id, { dueDate: addDays(due, 14), studentIds: [b.id] });
    await expect(continueHomework(ownerId, id, next)).rejects.toMatchObject({ kind: "conflict" });

    const now = await findHomework(ownerId, second.id);
    expect(now).toMatchObject({ round: 2, individual: true, title: "Afiş", assignee: "9-A · Ali Test" });
    expect(now?.items.map((i) => [i.text, i.checks.length])).toEqual([["Araştırma", 1], ["Taslak", 0], ["Sunum", 0]]);
    expect(now?.roster.map((r) => r.status)).toEqual(["PENDING"]);
    // Yeni haftadaki işaret öncekini değiştirmez
    for (const item of now?.items ?? []) await setHomeworkCheck(ownerId, second.id, { itemId: item.id, studentId: a.id, done: true });
    const before = await findHomework(ownerId, id);
    expect(before?.items.map((i) => i.checks.length)).toEqual([2, 1]);
    expect(before?.roster.map((r) => r.status)).toEqual(["DONE", "PARTIAL", "DONE"]);
    expect([...(before?.continued ?? [])].map(([s, r]) => [s, r.id])).toEqual([[a.id, second.id], [b.id, later.id]]);
    expect(before?.rounds.map((r) => r.id)).toEqual([id, second.id, later.id]);
    // Öğretmen ekranında güncel kontroller görünür
    expect((await homeworkForLesson(ownerId, cls.id, "Bilişim", today)).map((h) => [h.id, h.round])).toEqual([[later.id, 2], [second.id, 2]]);

    // Madde yalnızca kendi ödevinden silinir; kontrol silinince öğrenci yeniden devam ettirilebilir
    await expect(deleteHomeworkItem(ownerId, second.id, draft.id)).rejects.toMatchObject({ kind: "not_found" });
    await deleteHomeworkItem(ownerId, id, draft.id);
    await deleteHomework(ownerId, second.id);
    const again = await continueHomework(ownerId, id, next);
    expect((await findHomework(ownerId, again.id))?.items.map((i) => i.text)).toEqual(["Araştırma"]);

    // Bütün sınıf devam ederse ödev sınıfın ödevi olarak kalır; ezber parçası devam ettirilmez
    const all = await createHomework(ownerId, { classroomId: cls.id, subject: "Bilişim", title: "Test", dueDate: due });
    const allNext = await continueHomework(ownerId, all.id, { dueDate: addDays(due, 7), studentIds: [a.id, b.id, c.id] });
    expect(await findHomework(ownerId, allNext.id)).toMatchObject({ individual: false, assignee: "9-A" });
    await prisma.homework.update({ where: { id: allNext.id }, data: { kind: "MEMORIZATION" } });
    await expect(continueHomework(ownerId, allNext.id, { ...next, dueDate: addDays(due, 21) })).rejects.toMatchObject({ kind: "invalid" });
  });

  it("Ortaokul: gelmeyenin velisine aynı gün bildirim kaydı; notu düşen öğrenci Özet listesinde", async () => {
    const { ownerId, academicYearId } = await institution("Ortaokul Takibi", "MIDDLE_SCHOOL");
    const other = await institution("Başka Ortaokul", "MIDDLE_SCHOOL");
    const classA = await createClassroom(ownerId, { name: "7-A" });
    const a = await student(ownerId, "701", "Ali", classA.id);
    const b = await student(ownerId, "702", "Banu", classA.id);
    const teacher = await createTeacher(ownerId, { name: "Öğretmen" });
    const math = await createCourse(ownerId, { classroomId: classA.id, name: "Matematik", kind: "SCHOOL", teacherId: teacher.id });
    const turkish = await createCourse(ownerId, { classroomId: classA.id, name: "Türkçe", kind: "SCHOOL", teacherId: teacher.id });
    const [first] = await createSlots(ownerId, { classroomId: classA.id, courseId: turkish.id, teacherId: teacher.id, dayOfWeek: 1, startTime: "10:40", endTime: "11:20" });
    const [second] = await createSlots(ownerId, { classroomId: classA.id, courseId: math.id, teacherId: teacher.id, dayOfWeek: 1, startTime: "09:00", endTime: "09:40" });
    await takeAttendance(ownerId, { date: schoolDay, slotId: first, statuses: { [a.id]: "ABSENT", [b.id]: "LATE" } });
    await takeAttendance(ownerId, { date: schoolDay, slotId: second, statuses: { [a.id]: "ABSENT", [b.id]: "PRESENT" } });
    // İki derse gelmeyen tek öğrenci: ders başına birer kayıt, günde tek öğrenci
    expect((await lessonsOn(ownerId, schoolDay)).map((l) => l.absentIds)).toEqual([[a.id], [a.id]]);

    const list = await absenceNotices(ownerId, schoolDay);
    expect(list).toEqual([expect.objectContaining({ id: a.id, className: "7-A", lessons: [{ startTime: "09:00", subject: "Matematik" }, { startTime: "10:40", subject: "Türkçe" }], notice: null })]);
    expect(await absenceNotices(other.ownerId, schoolDay)).toEqual([]);
    await expect(updateAbsenceNotice(other.ownerId, { action: "sent", date: schoolDay, channel: "COPY", studentId: a.id })).rejects.toMatchObject({ kind: "not_found" });
    await updateAbsenceNotice(ownerId, { action: "sent", date: schoolDay, channel: "WHATSAPP", studentId: a.id, message: "Sayın Velimiz" });
    await updateAbsenceNotice(ownerId, { action: "sent", date: schoolDay, channel: "COPY", studentId: a.id, message: "Sayın Velimiz" });
    expect((await absenceNotices(ownerId, schoolDay))[0].notice).toMatchObject({ channel: "COPY" });
    await updateAbsenceNotice(ownerId, { action: "unsent", date: schoolDay, studentId: a.id });
    expect((await absenceNotices(ownerId, schoolDay))[0].notice).toBeNull();

    // Rapor sıklığı: ayar yoksa türün varsayılanı; haftada iki aralığında devam yalnızca o günlerden
    expect(await reportPeriod(ownerId, "HALF_WEEK")).toBe("HALF_WEEK");
    await expect(saveReportPeriod(ownerId, { period: "DAILY" })).rejects.toMatchObject({ kind: "invalid" });
    await saveReportPeriod(ownerId, { period: "BIWEEKLY" });
    expect(await reportPeriod(ownerId, "HALF_WEEK")).toBe("BIWEEKLY");
    const [ali] = await weeklyReports(ownerId, { ids: [a.id] }, schoolDay, addDays(schoolDay, 2));
    expect(ali.digest.attendance).toMatchObject({ total: 2, absent: 2 });
    expect(ali.digest.attendance.absentSubjects.sort()).toEqual(["Matematik", "Türkçe"]);
    const [later] = await weeklyReports(ownerId, { ids: [a.id] }, addDays(schoolDay, 3), addDays(schoolDay, 6));
    expect(later.digest.attendance.total).toBe(0);

    const [term1, term2] = await saveAcademicTerms(ownerId, academicYearId, { terms: [
      { name: "1. dönem", startsOn: "2026-09-07", endsOn: "2027-01-22" }, { name: "2. dönem", startsOn: "2027-02-08", endsOn: "2027-06-25" },
    ] });
    const subject = (await schoolGradeSheet(ownerId, classA.id, term1.id)).subjects.find((s) => s.name === "Matematik")?.id ?? "";
    const grade = (termId: string, studentId: string, field: "exam1" | "exam2", value: number) => setSchoolGrade(ownerId, { termId, studentId, subjectId: subject, field, value });
    await grade(term1.id, a.id, "exam1", 85);
    await grade(term1.id, a.id, "exam2", 64);
    await grade(term1.id, b.id, "exam1", 90);
    await grade(term1.id, b.id, "exam2", 80);
    await grade(term2.id, b.id, "exam1", 60);
    const watch = await schoolWatchList(ownerId, { includeRisk: false });
    expect(watch?.drops).toEqual([
      { studentId: b.id, name: "Banu Test", drops: [{ subject: "Matematik", from: "1. dönem puanı", to: "2. dönem puanı", before: 85, after: 60 }] },
      { studentId: a.id, name: "Ali Test", drops: [{ subject: "Matematik", from: "1. yazılı", to: "2. yazılı", before: 85, after: 64 }] },
    ]);
  });

  it("Öğretmen ve dersler: program şartı olmadan dersleri, sorumlu atanmamışları, ek üyeleri ve derse bağlı sınavları okur", async () => {
    const { ownerId } = await institution("Dahili Rapor", "INTERNAL_COURSES");
    const home = await createClassroom(ownerId, { name: "ANA-1" });
    const level5 = await createClassroom(ownerId, { name: "SEVİYE-5", level: "Seviye-5" });
    const level3 = await createClassroom(ownerId, { name: "SEVİYE-3", level: "Seviye-3" });
    const extraStudent = await student(ownerId, "901", "Zeynep", home.id);
    await addClassMember(ownerId, level5.id, { studentId: extraStudent.id });

    const hocaA = await createTeacher(ownerId, { name: "Ayşe Hoca" });
    const hocaB = await createTeacher(ownerId, { name: "Mehmet Hoca" });

    // Programsız öğretmenli ders + hem ders hem programda olan ders (tekrar etmemeli)
    const ilmihal5 = await createCourse(ownerId, { classroomId: level5.id, name: "İlmihal", kind: "RELIGIOUS", teacherId: hocaA.id });
    const ezber5 = await createCourse(ownerId, { classroomId: level5.id, name: "Ezber", kind: "RELIGIOUS", teacherId: hocaA.id });
    await createSlots(ownerId, { classroomId: level5.id, courseId: ezber5.id, teacherId: hocaA.id, dayOfWeek: 1, startTime: "09:00", endTime: "09:40" });
    // Ek program hocası aynı dersi veriyorsa ayrıca görünür
    await createSlots(ownerId, { classroomId: level5.id, courseId: ilmihal5.id, teacherId: hocaB.id, dayOfWeek: 2, startTime: "09:00", endTime: "09:40" });

    // Sorumlu atanmamış dersler: biri derse bağlı sınavla eşleşir, biri eşleşmeyenlerde kalır
    const kafiye5 = await createCourse(ownerId, { classroomId: level5.id, name: "Kafiye", kind: "RELIGIOUS" });
    await createCourse(ownerId, { classroomId: level3.id, name: "Bina", kind: "RELIGIOUS" });

    // Dışarıda alınan ders ve etüt rapor dışında kalır
    const externalCourse = await createCourse(ownerId, { classroomId: level5.id, name: "Dış Ders", kind: "SCHOOL", external: true, teacherId: hocaA.id });
    const studyCourse = await createCourse(ownerId, { classroomId: level5.id, name: "Etüt Dersi", kind: "STUDY", teacherId: hocaA.id });
    await createSlots(ownerId, { classroomId: level5.id, courseId: studyCourse.id, teacherId: hocaA.id, dayOfWeek: 3, startTime: "10:00", endTime: "10:40" });

    // Ana sınıfta da aynı adlı "Kafiye" dersi var; SEVİYE-5'e bağlı sınav yalnızca SEVİYE-5'in Kafiye dersiyle eşleşmeli
    await createCourse(ownerId, { classroomId: home.id, name: "Kafiye", kind: "RELIGIOUS", teacherId: hocaB.id });

    // Genel sınav: ek üye olan öğrencinin sonucu SEVİYE-5'teki İlmihal ve Ezber derslerine yansımalı
    const general = await createExam(ownerId, { name: "Genel 1", type: "SERBEST", date: schoolDay, booklets: 1 });
    await updateExam(ownerId, general.id, {
      wrongPer: 0,
      sections: [
        { name: "İlmihal", count: 4, keyA: "AAAA" },
        { name: "Ezber", count: 4, keyA: "BBBB" },
      ],
    });
    await importResults(ownerId, general.id, { rows: [{ studentNo: "901", booklet: "A", answers: "AAABBBBC" }], source: "TXT" });

    // Derse bağlı sınav: bölüm adı farklı olsa da tek bölümlü olduğundan bağlı dersle eşleşir; ANA-1 Kafiye'ye karışmaz
    const linked = await createExam(ownerId, { name: "Kafiye Sınavı", type: "SERBEST", date: schoolDay, booklets: 1, courseId: kafiye5.id });
    await updateExam(ownerId, linked.id, { wrongPer: 0, sections: [{ name: "Kafiye Deneme", count: 4, keyA: "CCCC" }] });
    await importResults(ownerId, linked.id, { rows: [{ studentNo: "901", booklet: "A", answers: "CCCD" }], source: "TXT" });

    // Dışarıda alınan ders için aynı adlı bölüm olsa bile hariç tutulur
    expect(externalCourse.external).toBe(true);

    const perf = await teacherPerformance(ownerId);
    // Aynı öğretmen + ders programda da olsa tek satır; dışarıda alınan ve etüt yok
    const ayseRows = perf.rows.filter((r) => r.teacherId === hocaA.id);
    expect(ayseRows.map((r) => `${r.className}:${r.subject}:${r.last}`)).toEqual([
      "SEVİYE-5:Ezber:3",
      "SEVİYE-5:İlmihal:3",
    ]);
    // Programda ek hoca olarak giren Mehmet Hoca da SEVİYE-5 İlmihal satırına sahip
    expect(perf.rows.filter((r) => r.teacherId === hocaB.id).map((r) => `${r.className}:${r.subject}:${r.last}`)).toEqual([
      "SEVİYE-5:İlmihal:3",
    ]);
    // Sorumlu atanmamış kartı en sonda; yalnızca SEVİYE-5 Kafiye eşleşir
    const lastTeacher = perf.teachers.at(-1);
    expect(lastTeacher).toMatchObject({ name: "Sorumlu atanmamış", unassigned: true });
    expect(lastTeacher?.rows.map((r) => `${r.className}:${r.subject}:${r.last}`)).toEqual(["SEVİYE-5:Kafiye:3"]);
    // Eşleşmeyenlerde ANA-1 Kafiye (derse bağlı sınav başka sınıfa ait) ve sorumlu atanmamış SEVİYE-3 Bina var; dış/etüt yok
    expect(perf.unmatched).toEqual([
      { teacher: "Mehmet Hoca", className: "ANA-1", subject: "Kafiye", unassigned: false },
      { teacher: "Sorumlu atanmamış", className: "SEVİYE-3", subject: "Bina", unassigned: true },
    ]);
    expect(perf.lessons).toBe(6);
    expect(perf.exams).toBe(2);
  });

  it("Dönem karnesi stüdyosu: form, toplu derece, ek alanlar, çoklu görüş, birim ortalaması, logo ve AÖL değerlendirme", async () => {
    const { ownerId, academicYearId } = await institution("AÖL Karne Birimi", "OPEN_HIGH_SCHOOL", { assessments: true, commonExams: true });
    const other = await institution("Başka Birim", "HIGH_SCHOOL");
    expect(await hasCapability(ownerId, "assessments")).toBe(true);

    const [term] = await saveAcademicTerms(ownerId, academicYearId, { terms: [{ name: "1. dönem", startsOn: "2026-09-07", endsOn: "2027-01-22" }] });
    const g1 = await createClassroom(ownerId, { name: "10-EN1" });
    const g2 = await createClassroom(ownerId, { name: "10-EN2" });
    const s1 = await student(ownerId, "701", "Ali", g1.id);
    const s2 = await student(ownerId, "702", "Veli", g1.id);
    const s3 = await student(ownerId, "703", "Can", g2.id);

    const softTeacher = await createTeacher(ownerId, { name: "Yazılım Hocası" });
    const otherTeacher = await createTeacher(ownerId, { name: "Diğer Hoca" });
    const soft1 = await createCourse(ownerId, { classroomId: g1.id, name: "Yazılım", kind: "VOCATIONAL", teacherId: softTeacher.id });
    const soft2 = await createCourse(ownerId, { classroomId: g2.id, name: "Yazılım", kind: "VOCATIONAL", teacherId: otherTeacher.id });

    // Birim ortalaması: aynı başlıklı TEMRİN-1 iki grupta; gelmeyen ortalamaya girmez
    const rubric = await createRubric(ownerId, { name: "Sınav", criteria: [{ name: "Puan", max: 100 }] });
    const t1g1 = await createAssessment(ownerId, { courseId: soft1.id, rubricId: rubric.id, date: "2026-12-01", type: "PRACTICE", title: "TEMRİN-1" });
    const t1g2 = await createAssessment(ownerId, { courseId: soft2.id, rubricId: rubric.id, date: "2026-12-01", type: "PRACTICE", title: "TEMRİN-1" });
    await saveScore(ownerId, t1g1.id, { studentId: s1.id, scores: [80] });
    await saveScore(ownerId, t1g1.id, { studentId: s2.id, absent: true });
    await saveScore(ownerId, t1g2.id, { studentId: s3.id, scores: [60] });

    // Ortak deneme ve seçim süzgeci
    const ex1 = await createExam(ownerId, { name: "İS-1", type: "SERBEST", date: "2026-12-05", booklets: 1 });
    await updateExam(ownerId, ex1.id, { wrongPer: 0, sections: [{ name: "Genel", count: 10, keyA: "AAAAAAAAAA" }] });
    await importResults(ownerId, ex1.id, { rows: [{ studentNo: "701", booklet: "A", answers: "AAAAABBBBB" }], source: "TXT" });

    // Form + toplu derece + grup/öğrenci ek alan çözümlemesi
    await saveEvaluationFormConfig(ownerId, {
      criteria: [{ id: "etut_vakit", label: "Etüt Saatlerine Riayeti" }, { id: "genel", label: "Genel Değerlendirme" }],
      extraFields: [{ id: "kitap", label: "Okuduğum Kitap", scope: "class" }, { id: "kulup", label: "Kulübü", scope: "student" }],
    });
    await bulkSaveRatings(ownerId, {
      termId: term.id,
      classroomId: g1.id,
      updates: [
        { studentId: s1.id, ratings: { etut_vakit: "VERY_GOOD" } },
        { studentId: s2.id, ratings: { etut_vakit: "GOOD" } },
      ],
    });
    await saveTermReportSelection(ownerId, {
      termId: term.id,
      examIds: [ex1.id],
      classExtrasPatch: { classroomId: g1.id, values: { kitap: "Emsile ve Bina" } },
    });
    await saveTermReportNote(ownerId, { termId: term.id, studentId: s1.id, extras: { kulup: "Bilgisayar Kulübü" } });
    await saveTermReportNote(ownerId, { termId: term.id, studentId: s2.id, extras: { kitap: "Avâmil" } });

    // Çoklu görüş ve öğretmen yetki sınırı
    await saveTermComment({ ownerId, teacherId: null, role: "OWNER" }, { termId: term.id, studentId: s1.id, sourceKey: "mentor", body: "Gayretli talebe." });
    await saveTermComment({ ownerId, teacherId: softTeacher.id, role: "TEACHER" }, { termId: term.id, studentId: s1.id, sourceKey: `course:${soft1.id}`, body: "Algoritmada çok iyi." });
    await expect(saveTermComment({ ownerId, teacherId: softTeacher.id, role: "TEACHER" }, { termId: term.id, studentId: s3.id, sourceKey: `course:${soft2.id}`, body: "Yetkisiz" })).rejects.toMatchObject({ kind: "forbidden" });
    await expect(saveTermComment({ ownerId, teacherId: softTeacher.id, role: "TEACHER" }, { termId: term.id, studentId: s1.id, sourceKey: "mentor", body: "Yetkisiz" })).rejects.toMatchObject({ kind: "forbidden" });

    // Tasarım ve logo izolasyonu
    await saveTermReportDesign(ownerId, {
      theme: "classic",
      accent: "emerald",
      title: "Ara Karne",
      subtitle: "2026–2027",
      intro: "Kıymetli velimiz.",
      blocks: ["summary", "exams", "written", "evaluation", "comments", "signatures"],
      writtenMode: "individual",
      showInstitutionAvg: true,
      signatures: ["Etüt Mesulü", "Veli"],
    });
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const { logoKey } = await uploadTermReportLogo(ownerId, new File([pngBytes], "logo.png", { type: "image/png" }));
    try {
      const read = await readTermReportLogo(ownerId, logoKey);
      expect(read.type).toBe("image/png");
      await expect(readTermReportLogo(other.ownerId, logoKey)).rejects.toMatchObject({ kind: "not_found" });

      const rep = await termReport(ownerId, g1.id, term.id, "2026-12-10");
      expect(rep.design).toMatchObject({ logoKey, theme: "classic", accent: "emerald", title: "Ara Karne" });
      expect(rep.institutionAverages.byTitle["TEMRİN-1"]).toBe(70);
      expect(rep.institutionAverages.overall).toBe(70);

      const ali = rep.students.find((x) => x.id === s1.id);
      const veli = rep.students.find((x) => x.id === s2.id);
      expect(ali?.ratings).toEqual({ etut_vakit: "VERY_GOOD" });
      expect(ali?.extras).toEqual([
        { id: "kitap", label: "Okuduğum Kitap", value: "Emsile ve Bina" },
        { id: "kulup", label: "Kulübü", value: "Bilgisayar Kulübü" },
      ]);
      expect(veli?.extras).toEqual([{ id: "kitap", label: "Okuduğum Kitap", value: "Avâmil" }]);
      expect(ali?.comments.map((c) => c.sourceKey)).toEqual(["mentor", `course:${soft1.id}`]);
      expect(ali?.exams[0]).toMatchObject({ name: "İS-1", net: 5, maxNet: 10, successPct: 50 });

      // Öğretmen kanaat görünümü
      const tc = await teacherTermComments(ownerId, softTeacher.id, term.id, soft1.id);
      expect(tc.students.find((x) => x.id === s1.id)?.comment).toBe("Algoritmada çok iyi.");
    } finally {
      await removeTermReportLogo(ownerId);
    }
  });
});
