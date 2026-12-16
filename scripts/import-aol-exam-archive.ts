import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { foldName } from "../src/modules/catalog";
import { fullName } from "../src/modules/enrollment/names";
import { importPeriodCourses, importStudents } from "../src/modules/enrollment/server";
import {
  bankUsage, createPeriodExam, findPeriodExam, previewPeriodExam, savePeriodExamAnswers, studentPeriodExamHistory,
} from "../src/modules/exams/server";
import { periodCourseGrades } from "../src/modules/exams/period-exam";
import { createItems } from "../src/modules/question-bank/server";
import { prisma } from "../src/shared/db";

const year = 2026;
const term = 1;
const exams = [
  { slug: "ilk", name: "1. Sınav", date: "2026-11-27", forms: 52, results: 36, rows: 362 },
  { slug: "ikinci", name: "2. Sınav", date: "2026-12-12", forms: 50, results: 30, rows: 279 },
] as const;

const code = z.string().regex(/^\d{3}$/);
const Master = z.object({
  courses: z.record(code, z.object({ answers: z.array(z.string().regex(/^[A-D]$/)).length(10) })),
  students: z.array(z.object({ id: z.number().int().positive(), name: z.string().trim().min(1), courses: z.array(code) })),
});
const Images = z.array(z.object({
  code, number: z.number().int().min(1).max(10), source: z.string().max(150), file: z.string().regex(/^(ilk|ikinci)-\d{3}-\d{2}\.png$/),
}));
type Student = { id: string; studentNo: string; firstName: string; lastName: string };

async function readExam(directory: string, meta: (typeof exams)[number]) {
  const [master, csv, images] = await Promise.all([
    readFile(join(directory, `${meta.slug}.json`), "utf8").then((raw) => Master.parse(JSON.parse(raw))),
    readFile(join(directory, `${meta.slug}.csv`), "utf8"),
    readFile(join(directory, "questions", `${meta.slug}.json`), "utf8").then((raw) => Images.parse(JSON.parse(raw))),
  ]);
  const students = new Map(master.students.filter((s) => s.courses.length).map((s) => [s.id, s]));
  if (students.size !== meta.forms) throw new Error(`${meta.name} form sayısı uyuşmuyor.`);
  const codes = [...new Set([...students.values()].flatMap((s) => s.courses))].sort();
  if (images.length !== codes.length * 10) throw new Error(`${meta.name} görsel sayısı uyuşmuyor.`);
  const pictures = new Map(images.map((i) => [`${i.code}/${i.number}`, i]));
  const sets = codes.map((code) => {
    const keyA = master.courses[code].answers.join("");
    const items = [...keyA].map((answer, i) => {
      const image = pictures.get(`${code}/${i + 1}`);
      if (!image || image.file !== `${meta.slug}-${code}-${String(i + 1).padStart(2, "0")}.png`) {
        throw new Error(`${meta.name} / ${code} / ${i + 1} görseli eksik.`);
      }
      return { ...image, answer };
    });
    return { code, keyA, items };
  });
  for (const image of images) {
    const file = await stat(join(directory, "questions", image.file));
    if (!file.isFile() || file.size < 8 || file.size > 5 * 1024 * 1024) throw new Error(`${image.file} geçersiz.`);
  }

  const marks = new Map<number, Map<string, string>>();
  const lines = csv.replace(/^\uFEFF/, "").trimEnd().split(/\r?\n/);
  const header = "Form No;T.C.;Ad Soyad;Ders Kodu;Ders Adı;Doğru;Yanlış;Boş;Puan;İşaretler";
  if (lines.shift() !== header || lines.length !== meta.rows) throw new Error(`${meta.name} CSV biçimi veya satır sayısı geçersiz.`);
  for (const line of lines) {
    const [no, , name, sourceCode, , d, y, b, score, raw] = line.split(";");
    const form = students.get(Number(no));
    const keyA = master.courses[sourceCode]?.answers.join("");
    const answers = raw?.replaceAll("CIFT", "*").replaceAll("-", " ");
    const existing = marks.get(Number(no)) ?? new Map<string, string>();
    if (!form || form.name !== name || !form.courses.includes(sourceCode) || !keyA || !answers ||
      !/^[A-D *]{10}$/.test(answers) || existing.has(sourceCode)) throw new Error(`Form ${no} / ${sourceCode} eşleşmedi.`);
    const grade = periodCourseGrades([{ name: sourceCode, count: 10, keyA, keyB: "" }], answers, 0)?.[0];
    if (!grade || grade.d !== Number(d) || grade.y !== Number(y) || grade.b !== Number(b) || grade.score !== Number(score)) {
      throw new Error(`Form ${no} / ${sourceCode} puanı uyuşmuyor.`);
    }
    existing.set(sourceCode, answers);
    marks.set(Number(no), existing);
  }
  if (marks.size !== meta.results) throw new Error(`${meta.name} sonuç sayısı uyuşmuyor.`);
  const participants = [...students.values()].map((student) => {
    const result = marks.get(student.id);
    if (result && student.courses.length !== result.size) throw new Error(`Form ${student.id} için ders sonucu eksik.`);
    return { ...student, answers: result ? student.courses.map((code) => result.get(code)).join("") : null };
  });
  return { ...meta, participants, sets, allStudents: master.students };
}

type Archive = Awaited<ReturnType<typeof readExam>>;

async function loadStudents(ownerId: string, archive: Archive, apply: boolean) {
  const list = () => prisma.student.findMany({ where: { ownerId }, select: { id: true, studentNo: true, firstName: true, lastName: true } });
  let existing = await list();
  const byName = (name: string) => existing.filter((s) => foldName(fullName(s)) === foldName(name));
  const missing = archive.allStudents.filter((s) => {
    const matches = byName(s.name);
    if (matches.length > 1) throw new Error(`Form ${s.id} birden fazla öğrenciyle eşleşiyor.`);
    return matches.length === 0;
  });
  if (apply && missing.length) {
    const occupied = new Set(existing.map((s) => Number(s.studentNo)));
    const rows = missing.map((s) => {
      const names = s.name.trim().split(/\s+/);
      return { studentNo: occupied.has(s.id) ? "" : String(s.id), lastName: names.pop(), firstName: names.join(" ") };
    });
    const result = await importStudents(ownerId, rows);
    if (result.errors.length) throw new Error(result.errors.join("\n"));
    existing = await list();
  }
  const resolve = (form: { id: number; name: string }): Student => {
    const matches = byName(form.name);
    if (matches.length !== 1) throw new Error(`Form ${form.id} için tek öğrenci bulunamadı.`);
    return matches[0];
  };
  return { missing: missing.length, resolve };
}

async function loadCourses(ownerId: string, academicYearId: string, workbook: Uint8Array<ArrayBuffer>) {
  const request = new FormData();
  const options = { academicYearId, term, createMissingSubjects: true };
  request.set("file", new File([workbook], "ders_dagilimi.xlsx"));
  request.set("options", JSON.stringify(options));
  const preview = await importPeriodCourses(ownerId, request);
  if (!preview.approval) throw new Error(preview.issues.filter((i) => i.blocking).map((i) => `${i.row}. satır: ${i.message}`).join("\n"));
  request.set("options", JSON.stringify({ ...options, approval: preview.approval }));
  await importPeriodCourses(ownerId, request);
  return preview.counts;
}

async function addQuestions(ownerId: string, institution: string, directory: string, archive: Archive) {
  const prefix = `${institution} 2026-2027 · ${archive.name} · `;
  const match = (sourceNote: string) => prisma.questionItem.findMany({
    where: { ownerId, sourceNote: { startsWith: sourceNote } },
    select: { id: true, subjectId: true, sourceNote: true, answer: true, imageKey: true, needsReview: true, archivedAt: true },
  });
  const catalog = new Map((await prisma.subject.findMany({ where: { ownerId } })).map((s) => [s.code, s]));
  const all = [];
  for (const set of archive.sets) {
    const subject = catalog.get(set.code);
    if (!subject) throw new Error(`Ders kodu ${set.code} bulunamadı.`);
    const stem = prefix + set.code + " · ";
    const notes = set.items.map((item) => `${stem}Soru ${item.number} · ${item.source}`);
    const current = new Map((await match(stem)).map((q) => [q.sourceNote, q]));
    const missing = set.items.flatMap((item, i) => current.has(notes[i]) ? [] : [{ ...item, sourceNote: notes[i] }]);
    if (missing.length) {
      const images = await Promise.all(missing.map((item) => readFile(join(directory, "questions", item.file))));
      await createItems(ownerId, null, missing.map(({ answer, sourceNote }) => ({ subject: subject.name, answer, sourceNote })),
        images, { allowSimilar: true });
    }
    const saved = await match(stem);
    if (saved.length !== 10) throw new Error(`Soru seti yinelenmiş veya eksik. Ders kodu ${set.code}.`);
    const ids = notes.map((note, i) => {
      const q = saved.find((q) => q.sourceNote === note);
      if (!q?.imageKey || q.answer !== set.items[i].answer || q.subjectId !== subject.id || q.needsReview || q.archivedAt) {
        throw new Error(`Kayıtlı soru değişmiş. Ders kodu ${set.code}, soru ${i + 1}.`);
      }
      return q.id;
    });
    all.push({ subjectId: subject.id, items: ids });
  }
  return all;
}

async function loadExam(ownerId: string, institution: string, directory: string, academicYearId: string, archive: Archive, resolve: (r: Archive["participants"][number]) => Student) {
  const people = archive.participants.map((p) => ({ ...p, student: resolve(p) }));
  const sets = await addQuestions(ownerId, institution, directory, archive);
  const input = { name: archive.name, date: archive.date, academicYearId, term, choices: 4, studentIds: people.map((p) => p.student.id), sets };
  const matching = await prisma.exam.findMany({ where: { ownerId, name: archive.name, date: new Date(archive.date) }, select: { id: true } });
  if (matching.length > 1) throw new Error(`${archive.name} birden fazla sınava karşılık geliyor.`);
  const preview = await previewPeriodExam(ownerId, input);
  const expected = new Map(archive.sets.map((s, i) => [s.code, sets[i].subjectId]));
  for (const p of people) {
    const participant = preview.participants.find((s) => s.id === p.student.id);
    if (!participant || JSON.stringify(participant.subjectIds) !== JSON.stringify(p.courses.map((code) => expected.get(code)))) {
      throw new Error(`${archive.name} / form ${p.id}: dönem dersleri basılı kapsamla aynı değil.`);
    }
  }
  if (!preview.approval) throw new Error(preview.problems.join("\n"));
  const { id } = matching[0] ?? await createPeriodExam(ownerId, { ...input, approval: preview.approval, requestId: preview.requestId });
  const exam = await findPeriodExam(ownerId, id);
  if (!exam || exam.academicYear !== year || exam.term !== term || exam.participants.length !== archive.forms ||
    JSON.stringify(exam.sections.map(({ subjectId, items, keyA }) => ({ subjectId, items, keyA }))) !==
    JSON.stringify(sets.map((s, i) => ({ ...s, keyA: archive.sets[i].keyA })))) {
    throw new Error(`${archive.name} için mevcut sınav farklı. Kayıt korunuyor.`);
  }
  let saved = 0;
  for (const p of people) {
    const record = exam.participants.find((r) => r.studentId === p.student.id);
    if (!record || JSON.stringify(record.subjectIds) !== JSON.stringify(p.courses.map((code) => expected.get(code)))) {
      throw new Error(`${archive.name} / form ${p.id}: kayıtlı kitapçık farklı.`);
    }
    if (p.answers === null || p.answers === record.answers) continue;
    if (record.answers !== null) throw new Error(`${archive.name} / form ${p.id}: farklı sonuç zaten kayıtlı.`);
    await savePeriodExamAnswers(ownerId, id, p.student.id, { answers: p.answers, version: record.version });
    saved++;
  }
  return { id, assigned: people.length, results: archive.results, saved, questions: sets.length * 10 };
}

async function main() {
  const { values } = parseArgs({ options: { owner: { type: "string" }, name: { type: "string" }, input: { type: "string" }, apply: { type: "boolean" } } });
  const { owner, name, input, apply } = values;
  if (!owner || !name?.trim() || !input || !process.env.DATABASE_URL || !process.env.STORAGE_DIR) {
    throw new Error("--owner, --name, --input, DATABASE_URL ve STORAGE_DIR gerekli.");
  }
  const institutions = await prisma.institution.findMany({ where: { id: owner }, select: { id: true, name: true } });
  const matching = institutions.filter((institution) => foldName(institution.name) === foldName(name));
  if (matching.length !== 1) throw new Error(`Kimliği ve adı eşleşen tek bir kurum bulunmalı: ${name}.`);
  const { id: ownerId, name: institution } = matching[0];
  const academicYear = await prisma.academicYear.findUnique({ where: { ownerId_year: { ownerId, year } } });
  if (!academicYear) throw new Error(`${institution} için 2026–2027 eğitim yılı bulunamadı.`);
  const bundles = await Promise.all(exams.map((exam) => readExam(input, exam)));
  const workbook = new Uint8Array(await readFile(join(input, "ders_dagilimi.xlsx")));
  const students = await loadStudents(ownerId, bundles[0], !!apply);
  if (!apply) {
    console.log(JSON.stringify({ mode: "preview", institution, year, term, missingStudents: students.missing,
      exams: bundles.map(({ name, date, forms, results, rows, sets }) => ({ name, date, forms, results, rows, questions: sets.length * 10 })) }, null, 2));
    return;
  }

  const courses = await loadCourses(ownerId, academicYear.id, workbook);
  const saved: Awaited<ReturnType<typeof loadExam>>[] = [];
  for (const bundle of bundles) saved.push(await loadExam(ownerId, institution, input, academicYear.id, bundle, students.resolve));
  const usage = await bankUsage(ownerId);
  const used = Object.values(usage.usage).filter((q) => q.uses.some(({ examId }) => saved.some(({ id }) => id === examId))).length;
  const secondExam = await findPeriodExam(ownerId, saved[1].id);
  const firstExam = await findPeriodExam(ownerId, saved[0].id);
  const student = secondExam?.participants.find((p) => p.grades && firstExam?.participants.some((a) => a.studentId === p.studentId && a.grades && a.subjectIds.some((id) => p.subjectIds.includes(id))));
  const progress = student ? await studentPeriodExamHistory(ownerId, student.studentId) : [];
  if (used !== 1180 || !progress.some((p) => p.attempts.filter((a) => a.status === "graded").length === 2)) {
    throw new Error("Soru kullanım geçmişi veya öğrenci puan geçmişi doğrulanamadı.");
  }
  console.log(JSON.stringify({ mode: "saved", institution, year, term, createdStudents: students.missing, courses, used, exams: saved }, null, 2));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
