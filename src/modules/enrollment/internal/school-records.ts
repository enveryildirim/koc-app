import { createHash } from "node:crypto";
import { foldName } from "@/modules/catalog";
import { prisma } from "@/shared/db";
import { conflict, invalid, notFound, tooLarge } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import {
  GRADE_FIELDS, SCHOOL_ABSENCE_HEADERS, SCHOOL_ABSENCE_SHEET, SCHOOL_GRADE_HEADERS, SCHOOL_GRADE_SHEET,
  parseAbsenceDays, parseSchoolScore, type GradeField, type Grades,
} from "../school-records";
import { normStudentNo } from "../studentInput";
import { findAcademicTerm } from "./academic-terms";
import { getClassroom } from "./classrooms";
import { listStudents } from "./students";
import { readWorkbookSheet } from "./workbook";

const MB = 1024 * 1024;
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const key = (studentId: string, subjectId: string) => `${studentId}/${subjectId}`;

/** Grubun okul dersleri (ders türü "Okul", arşivlenmemiş, kataloğa bağlı), ada göre. */
export async function schoolSubjects(ownerId: string, classroomId: string) {
  const courses = await prisma.course.findMany({
    where: { ownerId, classroomId, kind: "SCHOOL", archivedAt: null, subjectId: { not: null } },
    select: { subjectId: true, name: true, subjectRef: { select: { code: true } } },
  });
  return courses
    .flatMap((c) => (c.subjectId ? [{ id: c.subjectId, name: c.name, code: c.subjectRef?.code ?? "" }] : []))
    .sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

async function ownTerm(ownerId: string, termId: string) {
  const term = await findAcademicTerm(ownerId, termId);
  if (!term) throw notFound("Dönem bulunamadı.");
  return term;
}

const gradesOf = (row: { exam1: number | null; exam2: number | null; perf1: number | null; perf2: number | null }): Grades =>
  ({ exam1: row.exam1, exam2: row.exam2, perf1: row.perf1, perf2: row.perf2 });

/**
 * Grubun dönemlik okul not çizelgesi ve okul devamsızlığı: öğrenciler (ek üyeler dahil), okul dersleri, notlar
 * (`grades[öğrenci][ders]`) ve devamsızlık (`absences[öğrenci]`).
 */
export async function schoolGradeSheet(ownerId: string, classroomId: string, termId: string) {
  const [term, classroom] = await Promise.all([ownTerm(ownerId, termId), getClassroom(ownerId, classroomId)]);
  const [students, subjects] = await Promise.all([listStudents(ownerId, { inClass: classroom.id }, "name"), schoolSubjects(ownerId, classroom.id)]);
  const ids = students.map((s) => s.id);
  const [grades, absences] = await Promise.all([
    prisma.schoolGrade.findMany({ where: { termId: term.id, studentId: { in: ids } } }),
    prisma.schoolAbsence.findMany({ where: { termId: term.id, studentId: { in: ids } } }),
  ]);
  const byKey = new Map(grades.map((g) => [key(g.studentId, g.subjectId), gradesOf(g)]));
  const absenceOf = new Map(absences.map((a) => [a.studentId, { excused: a.excused, unexcused: a.unexcused }]));
  return {
    term: { id: term.id, name: term.name, startsOn: term.startsOn, endsOn: term.endsOn },
    classroom: { id: classroom.id, name: classroom.name },
    subjects,
    students: students.map((s) => ({
      id: s.id,
      name: `${s.firstName} ${s.lastName}`,
      studentNo: s.studentNo,
      grades: Object.fromEntries(subjects.map((sub) => [sub.id, byKey.get(key(s.id, sub.id)) ?? {}])) as Record<string, Grades>,
      absence: absenceOf.get(s.id) ?? null,
    })),
  };
}

async function assertStudentSubject(ownerId: string, studentId: string, subjectId: string) {
  const [student, subject] = await Promise.all([
    prisma.student.findFirst({ where: { id: studentId, ownerId }, select: { id: true } }),
    prisma.subject.findFirst({ where: { id: subjectId, ownerId }, select: { id: true } }),
  ]);
  if (!student) throw notFound("Öğrenci bulunamadı.");
  if (!subject) throw notFound("Ders bulunamadı.");
}

const score = z.union([z.number().min(0, "Not 0–100 arasında olmalı.").max(100, "Not 0–100 arasında olmalı."), z.null()]);
const GradeInput = z.object({
  termId: field.id("Dönem seçin."),
  studentId: field.id("Öğrenci seçin."),
  subjectId: field.id("Ders seçin."),
  field: z.enum(GRADE_FIELDS, "Geçersiz not alanı."),
  value: score,
});

/** Tek notu yazar ya da siler (value: 0–100 | null). Gövde: { termId, studentId, subjectId, field, value }. */
export async function setSchoolGrade(ownerId: string, input: unknown) {
  const b = parse(GradeInput, input);
  const term = await ownTerm(ownerId, b.termId);
  await assertStudentSubject(ownerId, b.studentId, b.subjectId);
  const value = b.value === null ? null : Math.round(b.value * 100) / 100;
  const where = { termId_studentId_subjectId: { termId: term.id, studentId: b.studentId, subjectId: b.subjectId } };
  const row = await prisma.schoolGrade.upsert({
    where,
    create: { termId: term.id, studentId: b.studentId, subjectId: b.subjectId, [b.field]: value },
    update: { [b.field]: value },
  });
  // Bütün notları silinen satır kalmasın
  if (GRADE_FIELDS.every((f) => row[f] === null)) await prisma.schoolGrade.delete({ where: { id: row.id } });
  return { saved: true };
}

const days = z.number().min(0, "Gün 0–365 arasında olmalı.").max(365, "Gün 0–365 arasında olmalı.").refine((n) => Math.round(n * 2) === n * 2, "Gün tam ya da yarım olmalı.");
const AbsenceInput = z.object({ termId: field.id("Dönem seçin."), studentId: field.id("Öğrenci seçin."), excused: days, unexcused: days });

/** Öğrencinin dönemlik okul devamsızlığını yazar; ikisi de 0 ise kayıt silinir. Gövde: { termId, studentId, excused, unexcused }. */
export async function setSchoolAbsence(ownerId: string, input: unknown) {
  const b = parse(AbsenceInput, input);
  const term = await ownTerm(ownerId, b.termId);
  const student = await prisma.student.findFirst({ where: { id: b.studentId, ownerId }, select: { id: true } });
  if (!student) throw notFound("Öğrenci bulunamadı.");
  if (!b.excused && !b.unexcused) {
    await prisma.schoolAbsence.deleteMany({ where: { termId: term.id, studentId: student.id } });
    return { saved: true };
  }
  const data = { excused: b.excused, unexcused: b.unexcused };
  await prisma.schoolAbsence.upsert({
    where: { termId_studentId: { termId: term.id, studentId: student.id } },
    create: { termId: term.id, studentId: student.id, ...data },
    update: data,
  });
  return { saved: true };
}

/** Excel şablonu satırları: notlar için öğrenci × okul dersi, devamsızlık için öğrenci başına bir satır; girilmiş değerlerle. */
export async function schoolRecordTemplate(ownerId: string, classroomId: string, termId: string, kind: "grades" | "absences") {
  const sheet = await schoolGradeSheet(ownerId, classroomId, termId);
  const cell = (v: number | null | undefined) => (v === null || v === undefined ? "" : v);
  if (kind === "absences") return sheet.students.map((s) => [s.studentNo, s.name, cell(s.absence?.excused), cell(s.absence?.unexcused)]);
  return sheet.students.flatMap((s) => sheet.subjects.map((sub) => [s.studentNo, s.name, sub.name, ...GRADE_FIELDS.map((f) => cell(s.grades[sub.id][f]))]));
}

const Options = z.object({
  kind: z.enum(["grades", "absences"], "Aktarım türü geçersiz."),
  classroomId: field.id("Grubu seçin."),
  termId: field.id("Dönemi seçin."),
  approval: z.string().optional(),
});

type Issue = { row: number; message: string; blocking: boolean };
type Action = "add" | "update" | "same";

/**
 * Form: file (.xlsx) ve options = { kind: grades | absences, classroomId, termId, approval? }. Onaysız çağrı önizler,
 * onaylı çağrı kaydeder. Notlarda boş hücre var olan notu değiştirmez; grupta olmayan öğrenci ve ders atlanır.
 */
export async function importSchoolRecords(ownerId: string, form: FormData) {
  const upload = form.get("file");
  if (!(upload instanceof File)) throw invalid("Excel dosyası seçin.");
  if (upload.size > 5 * MB) throw tooLarge("Excel dosyası en fazla 5 MB olabilir.");
  let raw: unknown;
  try { raw = JSON.parse(String(form.get("options") ?? "")); } catch { throw invalid("Aktarım seçenekleri geçersiz."); }
  const input = parse(Options, raw);
  const grades = input.kind === "grades";
  const sheetName = grades ? SCHOOL_GRADE_SHEET : SCHOOL_ABSENCE_SHEET;
  const matrix = await readWorkbookSheet(Buffer.from(await upload.arrayBuffer()), [sheetName], `“${sheetName}” sekmesi bulunamadı. Excel şablonunu kullanın.`);
  if (matrix.length < 2) throw invalid("Dosyada satır yok.");
  const columns = matrix[0].map((c) => foldName(String(c ?? "")));
  const col = (title: string) => columns.indexOf(foldName(title));
  const H = grades ? SCHOOL_GRADE_HEADERS : SCHOOL_ABSENCE_HEADERS;
  const noCol = col(H.studentNo);
  if (noCol < 0) throw invalid("Öğrenci No sütunu gerekli.");

  const sheet = await schoolGradeSheet(ownerId, input.classroomId, input.termId);
  const byNo = new Map(sheet.students.map((s) => [normStudentNo(s.studentNo), s]));
  const issues: Issue[] = [];
  const issue = (row: number, message: string, blocking = false) => issues.push({ row, message, blocking });
  const counts: Record<Action, number> = { add: 0, update: 0, same: 0 };
  const seen = new Map<string, number>();
  let skipped = 0;
  const gradeWrites: { studentId: string; subjectId: string; values: Grades }[] = [];
  const absenceWrites: { studentId: string; excused: number; unexcused: number }[] = [];
  const changes: { row: number; student: string; subject: string; action: Action }[] = [];

  if (grades) {
    const subjectCol = col(SCHOOL_GRADE_HEADERS.subject);
    if (subjectCol < 0) throw invalid("Ders sütunu gerekli.");
    const fieldCols = GRADE_FIELDS.map((f) => [f, col(SCHOOL_GRADE_HEADERS[f])] as const).filter(([, i]) => i >= 0);
    if (!fieldCols.length) throw invalid("En az bir not sütunu (1. Yazılı, 2. Yazılı, 1. Performans, 2. Performans) gerekli.");
    const subjectBy = new Map(sheet.subjects.flatMap((s) => [[foldName(s.name), s], ...(s.code ? [[foldName(s.code), s] as const] : [])]));
    matrix.slice(1).forEach((cells, i) => {
      const row = i + 2;
      if (cells.every((c) => c === null || c === "")) return;
      const values: Grades = {};
      let bad = false;
      for (const [f, idx] of fieldCols) {
        const v = parseSchoolScore(cells[idx]);
        if (v === undefined) continue;
        if (Number.isNaN(v)) bad = true;
        else values[f] = v;
      }
      if (bad) return issue(row, "Notlar 0–100 arasında sayı olmalı.", true);
      if (!Object.keys(values).length) { skipped++; return; }
      const no = String(cells[noCol] ?? "").trim();
      const student = no ? byNo.get(normStudentNo(no)) : undefined;
      if (!student) return issue(row, `Öğrenci No ${no || "(boş)"} ${sheet.classroom.name} grubunda yok; satır atlanır.`);
      const subjectName = String(cells[subjectCol] ?? "").trim();
      const subject = subjectBy.get(foldName(subjectName));
      if (!subject) return issue(row, `“${subjectName}” ${sheet.classroom.name} grubunun okul dersleri arasında yok; satır atlanır.`);
      const k = key(student.id, subject.id);
      if (seen.has(k)) return issue(row, `Aynı öğrenci ve ders ${seen.get(k)}. satırda da var.`, true);
      seen.set(k, row);
      const before = student.grades[subject.id];
      const hadAny = GRADE_FIELDS.some((f) => typeof before[f] === "number");
      const differs = (Object.keys(values) as GradeField[]).some((f) => before[f] !== values[f]);
      const action: Action = !hadAny ? "add" : differs ? "update" : "same";
      counts[action]++;
      changes.push({ row, student: student.name, subject: subject.name, action });
      if (action !== "same") gradeWrites.push({ studentId: student.id, subjectId: subject.id, values });
    });
  } else {
    const exCol = col(SCHOOL_ABSENCE_HEADERS.excused);
    const unCol = col(SCHOOL_ABSENCE_HEADERS.unexcused);
    if (exCol < 0 || unCol < 0) throw invalid("Özürlü ve Özürsüz sütunları gerekli.");
    matrix.slice(1).forEach((cells, i) => {
      const row = i + 2;
      if (cells.every((c) => c === null || c === "")) return;
      const ex = parseAbsenceDays(cells[exCol]);
      const un = parseAbsenceDays(cells[unCol]);
      if (ex === undefined && un === undefined) { skipped++; return; }
      if (Number.isNaN(ex) || Number.isNaN(un)) return issue(row, "Gün sayısı 0–365 arasında, tam ya da yarım olmalı.", true);
      const no = String(cells[noCol] ?? "").trim();
      const student = no ? byNo.get(normStudentNo(no)) : undefined;
      if (!student) return issue(row, `Öğrenci No ${no || "(boş)"} ${sheet.classroom.name} grubunda yok; satır atlanır.`);
      if (seen.has(student.id)) return issue(row, `Aynı öğrenci ${seen.get(student.id)}. satırda da var.`, true);
      seen.set(student.id, row);
      const next = { excused: ex ?? 0, unexcused: un ?? 0 };
      const before = student.absence;
      const action: Action = !before ? "add" : before.excused === next.excused && before.unexcused === next.unexcused ? "same" : "update";
      counts[action]++;
      changes.push({ row, student: student.name, subject: "", action });
      if (action !== "same") absenceWrites.push({ studentId: student.id, ...next });
    });
  }

  const ready = !issues.some((i) => i.blocking) && changes.length > 0;
  const state = sheet.students.map((s) => [s.id, s.grades, s.absence]);
  const approval = ready ? digest([ownerId, input.kind, sheet.term.id, sheet.classroom.id, state, gradeWrites, absenceWrites]) : null;
  const preview = { counts, changes, issues, skipped, approval };
  if (!input.approval) return { ...preview, saved: false };
  if (input.approval !== approval) throw conflict("Notlar ya da grup değişti. Dosyayı yeniden önizleyin.");
  const termId = sheet.term.id;
  await prisma.$transaction(async (tx) => {
    for (const w of gradeWrites) {
      await tx.schoolGrade.upsert({
        where: { termId_studentId_subjectId: { termId, studentId: w.studentId, subjectId: w.subjectId } },
        create: { termId, studentId: w.studentId, subjectId: w.subjectId, ...w.values },
        update: w.values,
      });
    }
    for (const w of absenceWrites) {
      const data = { excused: w.excused, unexcused: w.unexcused };
      await tx.schoolAbsence.upsert({ where: { termId_studentId: { termId, studentId: w.studentId } }, create: { termId, studentId: w.studentId, ...data }, update: data });
    }
  }, { timeout: 25_000 });
  return { ...preview, saved: true };
}

/**
 * Öğrencilerin bir eğitim yılındaki okul kayıtları (raporlar için): yılın dönemleri, dönem dönem ders notları ve
 * devamsızlık. Ders adı kataloğdan gelir.
 */
export async function studentSchoolRecords(ownerId: string, studentIds: string[], academicYearId: string) {
  const terms = await prisma.academicTerm.findMany({ where: { academicYearId, academicYear: { ownerId } }, orderBy: { startsOn: "asc" }, select: { id: true, name: true, startsOn: true, endsOn: true } });
  const termIds = terms.map((t) => t.id);
  const [grades, absences] = await Promise.all([
    prisma.schoolGrade.findMany({
      where: { termId: { in: termIds }, studentId: { in: studentIds } },
      select: { termId: true, studentId: true, subjectId: true, exam1: true, exam2: true, perf1: true, perf2: true, subject: { select: { name: true } } },
    }),
    prisma.schoolAbsence.findMany({ where: { termId: { in: termIds }, studentId: { in: studentIds } }, select: { termId: true, studentId: true, excused: true, unexcused: true } }),
  ]);
  return {
    terms,
    grades: grades.map((g) => ({ termId: g.termId, studentId: g.studentId, subjectId: g.subjectId, subject: g.subject.name, grades: gradesOf(g) })),
    absences,
  };
}
