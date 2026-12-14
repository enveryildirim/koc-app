import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { PrismaClient, type Prisma } from "@prisma/client";
import { z } from "zod";
import { foldName } from "../src/modules/catalog";
import { fullName } from "../src/modules/enrollment/names";
import type { ExamSection } from "../src/modules/exams/domain";
import { periodCourseGrades } from "../src/modules/exams/period-exam";
import { FORM_VERSION } from "../src/shared/omr/layout";

const code = z.string().regex(/^\d{3}$/);
const Master = z.object({
  courses: z.record(code, z.object({ answers: z.array(z.string().regex(/^[A-D]$/)).length(10) })),
  students: z.array(z.object({
    id: z.number().int().positive(),
    name: z.string().trim().min(1),
    tc: z.string().optional(),
    courses: z.array(code).max(16),
  })).min(1).max(2000),
});

const Options = z.object({
  owner: z.string().min(1),
  source: z.enum(["ilk", "ikinci"]),
  name: z.string().trim().min(1).max(120),
  date: z.iso.date(),
  year: z.string().regex(/^\d{4}$/).transform(Number),
  term: z.enum(["1", "2", "3"]).transform(Number),
  master: z.string().min(1),
  csv: z.string().min(1),
  "student-map": z.string().optional(),
  apply: z.boolean().default(false),
});

type Options = z.output<typeof Options>;
type Master = z.output<typeof Master>;
type LegacyRow = { form: number; code: string; tc: string; name: string; answers: string; score: number[] };
type CourseReport = { students: number; scoreSum: number; questions: { correct: number; wrong: number; blank: number; double: number }[] };

async function loadMaster(path: string) {
  const source = await readFile(path, "utf8");
  const payload = /^\s*(?:\/\/[^\n]*\n\s*)*window\.OPTIK_MASTER\s*=\s*([\s\S]+?)\s*;\s*$/.exec(source);
  if (!payload) throw new Error("Okuyucu veri dosyasında OPTIK_MASTER bulunamadı.");
  return Master.parse(JSON.parse(payload[1]));
}

function loadRows(csv: string): LegacyRow[] {
  const lines = csv.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const headings = lines.shift()?.split(";").map((cell) => foldName(cell)) ?? [];
  const fields = ["Form No", "Ders Kodu", "T.C.", "Ad Soyad", "İşaretler", "Doğru", "Yanlış", "Boş", "Puan"];
  const columns = fields.map((field) => headings.indexOf(foldName(field)));
  if (columns.includes(-1) || new Set(headings).size !== headings.length || !lines.length) {
    throw new Error("Eski optik okuyucudan indirilen, İşaretler sütununu içeren CSV gerekli.");
  }
  return lines.map((line, index) => {
    const cells = line.split(";").map((cell) => cell.trim());
    const [form, code, tc, name, marks, ...score] = columns.map((column) => cells[column] ?? "");
    const answers = marks.replaceAll("CIFT", "*").replaceAll("-", " ");
    if (cells.length !== headings.length || !/^\d{1,6}$/.test(form) || !/^\d{3}$/.test(code) || !name ||
      !/^[A-D *]{10}$/.test(answers) || score.some((value) => !/^\d{1,3}$/.test(value))) {
      throw new Error(`CSV satırı ${index + 2} geçersiz.`);
    }
    return { form: Number(form), code, tc, name, answers, score: score.map(Number) };
  });
}

function prepareResults(master: Master, rows: LegacyRow[]) {
  const layout = new Map(master.students.filter((student) => student.courses.length).map((student) => [student.id, student]));
  if (new Set(master.students.map((student) => student.id)).size !== master.students.length) {
    throw new Error("Okuyucu veri dosyasında yinelenen form numarası var.");
  }
  const validCodes = new Set(Object.keys(master.courses));
  for (const { id, courses } of layout.values()) {
    if (courses.some((code, index) => !validCodes.has(code) || (index > 0 && code <= courses[index - 1]))) {
      throw new Error(`Form ${id} için ders sırası veya ders kodu geçersiz.`);
    }
  }

  const byForm = new Map<number, Map<string, string>>();
  const report = new Map<string, CourseReport>();
  for (const row of rows) {
    const form = layout.get(row.form);
    if (!form?.courses.includes(row.code) || foldName(form.name) !== foldName(row.name) ||
      (form.tc && row.tc !== form.tc)) throw new Error(`Form ${row.form} / ders ${row.code}: CSV ile okuyucu verisi eşleşmiyor.`);
    const answers = byForm.get(row.form) ?? new Map<string, string>();
    if (answers.has(row.code)) throw new Error(`Form ${row.form} / ders ${row.code}: yinelenen sonuç.`);
    answers.set(row.code, row.answers);
    byForm.set(row.form, answers);

    const keyA = master.courses[row.code].answers.join("");
    const [grade] = periodCourseGrades([{ name: row.code, count: keyA.length, keyA, keyB: "" }], row.answers, 0) ?? [];
    if (!grade || [grade.d, grade.y, grade.b, grade.score].some((value, i) => value !== row.score[i])) {
      throw new Error(`Form ${row.form} / ders ${row.code}: CSV puanı cevap anahtarıyla uyuşmuyor.`);
    }
    const course = report.get(row.code) ?? {
      students: 0, scoreSum: 0,
      questions: Array.from({ length: keyA.length }, () => ({ correct: 0, wrong: 0, blank: 0, double: 0 })),
    };
    course.students++;
    course.scoreSum += grade.score ?? 0;
    course.questions.forEach((question, index) => {
      const mark = row.answers[index];
      if (mark === "*") question.double++;
      if (mark === " ") question.blank++;
      else if (mark === keyA[index]) question.correct++;
      else question.wrong++;
    });
    report.set(row.code, course);
  }

  return {
    forms: [...layout.values()].map((form) => {
      const answers = byForm.get(form.id);
      if (answers && answers.size !== form.courses.length) throw new Error(`Form ${form.id} için CSV'de eksik ders sonucu var.`);
      return { ...form, answers: answers ? form.courses.map((code) => answers.get(code)).join("") : null };
    }),
    analysis: [...report].sort(([a], [b]) => a.localeCompare(b)).map(([code, course]) => ({
      code, students: course.students, mean: Number((course.scoreSum / course.students).toFixed(2)), questions: course.questions,
    })),
    rows: rows.length,
  };
}

async function importExam(
  tx: Prisma.TransactionClient, opts: Options, master: Master, prepared: ReturnType<typeof prepareResults>,
  manual: Record<string, string>,
) {
  const ownerId = opts.owner;
  const [institution, year, catalog, students] = await Promise.all([
    tx.institution.findUnique({ where: { id: ownerId }, select: { name: true } }),
    tx.academicYear.findUnique({ where: { ownerId_year: { ownerId, year: opts.year } } }),
    tx.subject.findMany({ where: { ownerId }, select: { id: true, code: true, name: true } }),
    tx.student.findMany({ where: { ownerId }, select: { id: true, studentNo: true, firstName: true, lastName: true } }),
  ]);
  if (!institution || !year) throw new Error("Kurum veya seçilen eğitim yılı bulunamadı.");

  const catalogByCode = new Map(catalog.map((subject) => [subject.code, subject]));
  const usedCodes = [...new Set(prepared.forms.flatMap((form) => form.courses))].sort();
  const missing = usedCodes.filter((code) => !catalogByCode.has(code));
  if (missing.length) throw new Error(`Katalogda bulunmayan ders kodları: ${missing.join(", ")}`);
  const subjects = usedCodes.map((code) => {
    const subject = catalogByCode.get(code);
    if (!subject) throw new Error("Ders bulunamadı.");
    return { ...subject, initialKey: master.courses[code].answers.join("") };
  });
  const subjectIds = new Map(subjects.map((subject) => [subject.code, subject.id]));
  const sections: ExamSection[] = subjects.map((s) => ({
    subjectId: s.id, name: s.name, count: s.initialKey.length, keyA: s.initialKey, keyB: "",
  }));

  if (Object.keys(manual).some((form) => !prepared.forms.some((entry) => String(entry.id) === form))) {
    throw new Error("Öğrenci eşleştirme dosyasında bu sınava ait olmayan form numarası var.");
  }
  const participants = prepared.forms.map((form) => {
    const number = manual[String(form.id)];
    const candidates = number
      ? students.filter((student) => student.studentNo === number)
      : students.filter((student) => foldName(fullName(student)) === foldName(form.name));
    const student = candidates.length === 1 ? candidates[0] : null;
    if (!student) throw new Error(`Form ${form.id} için kurum öğrencisini öğrenci eşleştirme dosyasında belirtin.`);
    return {
      studentId: student.id, studentName: fullName(student), studentNo: student.studentNo,
      subjectIds: JSON.stringify(form.courses.map((code) => subjectIds.get(code))), answers: form.answers,
    };
  });
  if (new Set(participants.map((participant) => participant.studentId)).size !== participants.length) {
    throw new Error("Bir öğrenciye birden fazla eski form bağlandı.");
  }

  const requestKey = createHash("sha256").update(JSON.stringify(["aol-history", ownerId, opts.source])).digest("hex");
  const date = new Date(opts.date);
  const sectionsJson = JSON.stringify(sections);
  const subjectsJson = JSON.stringify(subjects);
  const existing = await tx.examPersonalization.findUnique({
    where: { requestKey },
    include: { exam: true, participants: { select: { studentId: true, subjectIds: true, answers: true } } },
  });
  if (existing && (existing.exam.ownerId !== ownerId || existing.exam.name !== opts.name ||
    existing.exam.date.getTime() !== date.getTime() || existing.academicYear !== opts.year || existing.term !== opts.term ||
    existing.exam.sections !== sectionsJson || existing.subjects !== subjectsJson || existing.participants.length !== participants.length)) {
    throw new Error("Bu kaynağın mevcut denemesi farklı. Var olan deneme ve sonuçlar korundu.");
  }
  if (!existing && await tx.exam.findFirst({ where: { ownerId, name: opts.name, date }, select: { id: true } })) {
    throw new Error("Bu ad ve tarihle bir deneme zaten var.");
  }

  const existingByStudent = new Map(existing?.participants.map((p) => [p.studentId, p]));
  const incoming = participants.filter((p) => {
    const previous = existingByStudent.get(p.studentId);
    if (existing && (!previous || previous.subjectIds !== p.subjectIds)) {
      throw new Error("Öğrenci veya ders eşleştirmesi önceki aktarımdan farklı.");
    }
    if (p.answers !== null && previous?.answers != null && previous.answers !== p.answers) {
      throw new Error(`Öğrenci No ${p.studentNo} için farklı bir sonuç kayıtlı. Var olan sonuç korundu.`);
    }
    return p.answers !== null && previous?.answers == null;
  });

  const now = new Date();
  let examId = existing?.examId ?? null;
  if (opts.apply && !examId) {
    const exam = await tx.exam.create({
      data: {
        ownerId, name: opts.name, date, sections: sectionsJson, type: "PERIOD4", bookletB: false, booklets: 1, wrongPer: 0,
        personalization: {
          create: {
            academicYear: opts.year, term: opts.term, formVersion: FORM_VERSION, subjects: subjectsJson, questions: "[]", requestKey,
            participants: { createMany: { data: participants.map((p) => ({ ...p, gradedAt: p.answers === null ? null : now })) } },
          },
        },
      },
      select: { id: true },
    });
    examId = exam.id;
  } else if (opts.apply && examId) {
    for (const { studentId, answers } of incoming) {
      const result = await tx.examParticipant.updateMany({
        where: { examId, studentId, answers: null }, data: { answers, gradedAt: now },
      });
      if (result.count !== 1) throw new Error("Öğrenci sonucu değişti. Aktarımı tekrar önizleyin.");
    }
  }

  const recorded = new Set(existing?.participants.filter((p) => p.answers !== null).map((p) => p.studentId));
  incoming.forEach((p) => recorded.add(p.studentId));
  return {
    mode: opts.apply ? "saved" : "preview", institution: institution.name, examId, name: opts.name, date: opts.date,
    courses: subjects.length, participants: participants.length, results: recorded.size,
    incoming: incoming.length, pending: participants.length - recorded.size, csvRows: prepared.rows,
    courseAnalysis: prepared.analysis,
  };
}

async function main() {
  const { values } = parseArgs({ options: {
    owner: { type: "string" }, source: { type: "string" }, name: { type: "string" }, date: { type: "string" },
    year: { type: "string" }, term: { type: "string" }, master: { type: "string" }, csv: { type: "string" },
    "student-map": { type: "string" }, apply: { type: "boolean" },
  } });
  const opts = Options.parse(values);
  if (!process.env.DATABASE_URL) throw new Error("Hedef test veritabanı için DATABASE_URL belirtilmeli.");
  const [master, csv, manual] = await Promise.all([
    loadMaster(opts.master), readFile(opts.csv, "utf8"),
    opts["student-map"] ? readFile(opts["student-map"], "utf8").then((text) => (
      z.record(z.string().regex(/^\d+$/), z.string().min(1)).parse(JSON.parse(text))
    )) : {},
  ]);
  const prepared = prepareResults(master, loadRows(csv));
  const db = new PrismaClient();
  try {
    const report = await db.$transaction((tx) => importExam(tx, opts, master, prepared, manual), { timeout: 30_000 });
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  if (error instanceof z.ZodError) {
    console.error(error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n"));
  } else {
    console.error(error instanceof Error ? error.message : String(error));
  }
  process.exitCode = 1;
});
