import { createHash } from "node:crypto";
import { prisma } from "@/shared/db";
import { conflict, invalid, notFound, tooLarge } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { listStudents, readWorkbookSheet } from "@/modules/enrollment/server";
import { normStudentNo } from "@/modules/enrollment";
import { findCourse } from "@/modules/schedule/server";
import { WRITTEN_IMPORT_HEADERS, WRITTEN_IMPORT_SHEET, parseWrittenScore } from "../written-import";

const MB = 1024 * 1024;
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const fold = (s: string) => s.toLocaleLowerCase("tr").replace(/\s+/g, " ").trim();

const Options = z.object({
  courseId: field.id("Dersi seçin."),
  date: field.ymd("Tarihi seçin."),
  title: field.text(80, "Başlık gerekli (en çok 80 karakter)."),
  maxScore: field.int(1, 1000, "En yüksek puan 1–1000 arasında olmalı."),
  approval: z.string().optional(),
});

async function courseRoster(ownerId: string, courseId: string) {
  const course = await findCourse(ownerId, courseId);
  if (!course) throw notFound("Ders bulunamadı.");
  const students = await listStudents(ownerId, { inClass: course.classroomId }, "name");
  return { course, students };
}

/** Excel şablonu satırları: dersin grubundaki öğrenciler, puanı boş. */
export async function writtenImportTemplate(ownerId: string, courseId: string) {
  const { students } = await courseRoster(ownerId, courseId);
  return students.map((s) => [s.studentNo, `${s.firstName} ${s.lastName}`, ""]);
}

const headers = {
  studentNo: [WRITTEN_IMPORT_HEADERS.studentNo, "Öğrenci Numarası", "Numara"],
  score: [WRITTEN_IMPORT_HEADERS.score, "Not", "Sınav Puanı"],
};

type Issue = { row: number; message: string; blocking: boolean };

/**
 * Form: file (.xlsx) ve options = { courseId, date, title, maxScore, approval? }. Onaysız çağrı önizler; onaylı çağrı
 * dersin grubunda bir yazılı değerlendirme açar ve puanları kaydeder. Grupta olmayan numara atlanır; aynı ders, tarih ve
 * başlıkla yazılı varsa aktarım yapılmaz (iki kez aktarılmasın).
 */
export async function importWrittenResults(ownerId: string, form: FormData) {
  const upload = form.get("file");
  if (!(upload instanceof File)) throw invalid("Excel dosyası seçin.");
  if (upload.size > 5 * MB) throw tooLarge("Excel dosyası en fazla 5 MB olabilir.");
  let raw: unknown;
  try { raw = JSON.parse(String(form.get("options") ?? "")); } catch { throw invalid("Aktarım seçenekleri geçersiz."); }
  const input = parse(Options, raw);
  const matrix = await readWorkbookSheet(Buffer.from(await upload.arrayBuffer()), [WRITTEN_IMPORT_SHEET], `“${WRITTEN_IMPORT_SHEET}” sekmesi bulunamadı. Excel şablonunu kullanın.`);
  if (matrix.length < 2) throw invalid("Dosyada sonuç satırı yok.");
  const columns = matrix[0].map((cell) => fold(String(cell ?? "")));
  const col = (keys: readonly string[]) => columns.findIndex((name) => keys.some((key) => fold(key) === name));
  const noCol = col(headers.studentNo);
  const scoreCol = col(headers.score);
  if (noCol < 0 || scoreCol < 0) throw invalid("Öğrenci No ve Puan sütunları gerekli.");

  const { course, students } = await courseRoster(ownerId, input.courseId);
  const byNo = new Map(students.map((s) => [normStudentNo(s.studentNo), s]));
  const issues: Issue[] = [];
  const issue = (row: number, message: string, blocking = false) => issues.push({ row, message, blocking });
  const rows: { row: number; studentId: string; student: string; score: number | null }[] = [];
  const seen = new Map<string, { row: number; score: number | null }>();
  let skipped = 0;
  matrix.slice(1).forEach((cells, i) => {
    const row = i + 2;
    if (cells.every((cell) => cell === null || cell === "")) return;
    const score = parseWrittenScore(cells[scoreCol], input.maxScore);
    if (score === undefined) { skipped++; return; }
    if (Number.isNaN(score)) return issue(row, `Puan 0–${input.maxScore} arasında bir sayı ya da “G” (gelmedi) olmalı.`, true);
    const no = String(cells[noCol] ?? "").trim();
    if (!no) return issue(row, "Öğrenci No boş; satır atlanır.");
    const student = byNo.get(normStudentNo(no));
    if (!student) return issue(row, `Öğrenci No ${no} ${course.classroom.name} grubunda yok; satır atlanır.`);
    const dupe = seen.get(student.id);
    if (dupe) {
      if (dupe.score === score) return issue(row, `Yinelenen satır (${dupe.row}). Bir kez kaydedilir.`);
      return issue(row, `Aynı öğrenci için ${dupe.row}. satırda başka puan var.`, true);
    }
    seen.set(student.id, { row, score });
    rows.push({ row, studentId: student.id, student: `${student.firstName} ${student.lastName}`, score });
  });
  const existing = await prisma.assessment.findFirst({
    where: { ownerId, courseId: course.id, date: input.date, title: input.title, type: "WRITTEN" },
    select: { id: true },
  });
  if (existing) issue(0, `${course.name} dersinde bu tarih ve başlıkla bir yazılı zaten var. Başlığı değiştirin ya da var olanı silin.`, true);
  const counts = { scored: rows.filter((r) => r.score !== null).length, absent: rows.filter((r) => r.score === null).length };
  const ready = !issues.some((i) => i.blocking) && rows.length > 0;
  const approval = ready ? digest([ownerId, course.id, input.date, input.title, input.maxScore, rows.map((r) => [r.studentId, r.score])]) : null;
  const preview = { course: { id: course.id, name: course.name, classroom: course.classroom.name }, counts, rows, issues, skipped, approval, assessmentId: null as string | null };
  if (!input.approval) return { ...preview, saved: false };
  if (input.approval !== approval) throw conflict("Dosya ya da grup değişti. Dosyayı yeniden önizleyin.");

  const max = input.maxScore;
  const assessment = await prisma.$transaction(async (tx) => {
    const again = await tx.assessment.count({ where: { ownerId, courseId: course.id, date: input.date, title: input.title, type: "WRITTEN" } });
    if (again) throw conflict("Bu yazılı az önce kaydedildi. Sayfayı yenileyin.");
    const created = await tx.assessment.create({
      data: {
        ownerId, courseId: course.id, teacherId: null, date: input.date, title: input.title, type: "WRITTEN",
        rubricName: "Excel aktarımı", criteria: JSON.stringify([{ name: "Puan", max }]), maxTotal: max,
      },
    });
    await tx.assessmentScore.createMany({
      data: rows.map((r) => r.score === null
        ? { assessmentId: created.id, studentId: r.studentId, scores: "[]", total: null, percent: null, absent: true }
        : { assessmentId: created.id, studentId: r.studentId, scores: JSON.stringify([r.score]), total: r.score, percent: Math.round((r.score * 1000) / max) / 10, absent: false }),
    });
    return created;
  });
  return { ...preview, saved: true, assessmentId: assessment.id };
}
