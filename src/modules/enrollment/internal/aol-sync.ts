import { createHash, randomUUID } from "node:crypto";
import { foldName } from "@/modules/catalog";
import { prisma } from "@/shared/db";
import { conflict, invalid, notFound, tooLarge } from "@/shared/errors";
import { AolError, fetchAolStudent } from "@/shared/aol-web/client";
import { parseAolTerm, type AolCourse } from "@/shared/aol-web/parse";
import { parse } from "@/shared/validation";
import {
  AOL_SYNC_DELAY_SECONDS, AOL_SYNC_MAX_STUDENTS, aolOfficialScore, maskUsername, readCredentialRows, rowsFromText,
  type AolCredentialIssue, type AolSyncItemStatus, type AolSyncStatus,
} from "../aol-sync";
import { ImportInput, applyPeriodCoursePreview, buildPeriodCoursePreview, type PeriodCourseFile } from "./period-course-import";
import { readWorkbookSheet } from "./workbook";

/**
 * AÖL sistemi aktarımı (notes/aol-sistem-aktarimi.md): öğrencilerin AÖL bilgileriyle Dönem Dersleri sayfası sırayla
 * çekilir, sonra önizlenip dönem dersi ve resmî sonuç kayıtlarına yazılır.
 *
 * İş sunucu sürecinin belleğindedir (tek süreç, Dokploy). Şifreler yalnızca kuyrukta durur ve öğrencinin işi bitince
 * silinir; kayda, günlüğe ve yanıta yazılmaz. Biten iş JOB_TTL_MS sonra bellekten silinir. Platform genelinde aynı anda
 * tek iş çalışır (AÖL sitesine yük binmesin).
 */
const JOB_TTL_MS = 2 * 60 * 60 * 1000;
const MB = 1024 * 1024;

type Item = {
  line: number;
  studentNo: string;
  masked: string;
  status: AolSyncItemStatus;
  error?: string;
  studentName?: string;
  term?: string;
  courses?: AolCourse[];
};
type Job = {
  id: string;
  ownerId: string;
  status: AolSyncStatus;
  startedAt: Date;
  finishedAt?: Date;
  items: Item[];
  issues: AolCredentialIssue[];
  /** Sıradaki öğrencilerin giriş bilgileri: işlenen öğrencinin kaydı hemen silinir. */
  queue: Map<number, { username: string; password: string }>;
};

// Geliştirmede modül yeniden yüklense de işler kaybolmasın
const store = ((globalThis as { __aolSync?: { jobs: Map<string, Job> } }).__aolSync ??= { jobs: new Map<string, Job>() });

function expire() {
  const now = Date.now();
  for (const [ownerId, job] of store.jobs) {
    if (job.finishedAt && now - job.finishedAt.getTime() > JOB_TTL_MS) store.jobs.delete(ownerId);
  }
}

const running = () => [...store.jobs.values()].find((job) => job.status === "running");

async function readList(form: FormData) {
  const upload = form.get("file");
  const text = String(form.get("text") ?? "");
  let matrix: unknown[][];
  if (upload instanceof File && upload.size) {
    if (upload.size > 2 * MB) throw tooLarge("Dosya en fazla 2 MB olabilir.");
    if (/\.xlsx$/i.test(upload.name)) matrix = await readWorkbookSheet(Buffer.from(await upload.arrayBuffer()), [], "Excel dosyasında sekme yok.");
    else {
      const bytes = new Uint8Array(await upload.arrayBuffer());
      let decoded: string;
      try { decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { decoded = new TextDecoder("windows-1254").decode(bytes); } // Türkçe Windows Excel'in CSV'si
      matrix = rowsFromText(decoded);
    }
  } else if (text.trim()) {
    if (text.length > 200_000) throw tooLarge("Liste çok uzun.");
    matrix = rowsFromText(text);
  } else throw invalid("Öğrenci listesini yükleyin ya da yapıştırın.");
  const result = readCredentialRows(matrix);
  if (!result.credentials.length) throw invalid(result.issues[0]?.message ?? "Listede öğrenci yok. Her satırda T.C. ve şifre olmalı.");
  if (result.credentials.length > AOL_SYNC_MAX_STUDENTS) throw invalid(`Bir aktarımda en çok ${AOL_SYNC_MAX_STUDENTS} öğrenci çekilebilir.`);
  return result;
}

/** Listeyi okuyup işi başlatır ve hemen döner; iş arka planda sürer. */
export async function startAolSync(ownerId: string, form: FormData) {
  expire();
  const { credentials, issues } = await readList(form);
  const busy = running();
  if (busy) throw conflict(busy.ownerId === ownerId ? "Bu birimde süren bir aktarım var." : "Başka bir birimin AÖL aktarımı sürüyor. Birkaç dakika sonra tekrar deneyin.");
  const job: Job = {
    id: randomUUID(), ownerId, status: "running", startedAt: new Date(), issues,
    items: credentials.map((c) => ({ line: c.line, studentNo: c.studentNo, masked: maskUsername(c.username), status: "waiting" })),
    queue: new Map(credentials.map((c) => [c.line, { username: c.username, password: c.password }])),
  };
  store.jobs.set(ownerId, job);
  void run(job);
  return { id: job.id };
}

async function pause(job: Job, ms: number) {
  const until = Date.now() + ms;
  while (job.status === "running" && Date.now() < until) await new Promise((r) => setTimeout(r, Math.min(250, until - Date.now())));
}

async function run(job: Job) {
  const [min, max] = AOL_SYNC_DELAY_SECONDS;
  try {
    for (const [index, item] of job.items.entries()) {
      if (job.status !== "running") break;
      const login = job.queue.get(item.line);
      job.queue.delete(item.line);
      if (!login) continue;
      item.status = "running";
      try {
        const student = await fetchAolStudent(login.username, login.password);
        Object.assign(item, { status: "done", studentName: student.studentName, term: student.term, courses: student.courses });
      } catch (e) {
        item.status = "failed";
        if (e instanceof AolError) item.error = e.message;
        else {
          item.error = "Beklenmeyen bir hata oluştu.";
          console.error("AÖL aktarımı:", e instanceof Error ? e.name : "hata"); // ayrıntı (istek gövdesi) günlüğe yazılmaz
        }
      }
      if (index < job.items.length - 1) await pause(job, (min + Math.random() * (max - min)) * 1000);
    }
  } finally {
    job.queue.clear();
    if (job.status === "running") job.status = "done";
    for (const item of job.items) if (item.status === "waiting" || item.status === "running") item.status = "waiting";
    job.finishedAt = new Date();
  }
}

/** Süren işi durdurur; alınanlar kalır. Sıradaki giriş bilgileri hemen silinir. */
export function cancelAolSync(ownerId: string) {
  const job = store.jobs.get(ownerId);
  if (!job || job.status !== "running") throw notFound("Süren aktarım yok.");
  job.status = "cancelled";
  job.queue.clear();
  return { ok: true };
}

/** Birimin son işi (yoksa null): ilerleme ve öğrenci satırları. Şifre ve kimlik numarasının açığı yoktur. */
export async function aolSyncStatus(ownerId: string) {
  expire();
  const job = store.jobs.get(ownerId);
  if (!job) return null;
  const terms = new Map<string, number>();
  for (const item of job.items) if (item.term) terms.set(item.term, (terms.get(item.term) ?? 0) + 1);
  const common = [...terms].sort((a, b) => b[1] - a[1])[0]?.[0];
  const aolTerm = common ? parseAolTerm(common) : null;
  const year = aolTerm && await prisma.academicYear.findFirst({ where: { ownerId, year: aolTerm.year }, select: { id: true } });
  return {
    id: job.id,
    status: job.status,
    startedAt: job.startedAt.toISOString(),
    finishedAt: job.finishedAt?.toISOString() ?? null,
    total: job.items.length,
    done: job.items.filter((i) => i.status === "done").length,
    failed: job.items.filter((i) => i.status === "failed").length,
    issues: job.issues,
    terms: [...terms].map(([term, count]) => ({ term, count })),
    suggestion: aolTerm ? { academicYearId: year?.id ?? null, term: aolTerm.term } : null,
    items: job.items.map(({ courses, ...item }) => ({
      ...item,
      courseCount: courses?.length ?? 0,
      scoreCount: courses?.filter((c) => aolOfficialScore(c.score) !== undefined).length ?? 0,
    })),
  };
}

const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const wholeOrNull = (n: number | null) => (n !== null && Number.isInteger(n) && n >= 0 && n < 1000 ? n : null);
const SUBJECT_ROW_BASE = 10_000;

/** Biten işin öğrenci ve derslerini dönem dersi aktarımının dosya biçimine çevirir; satır numaraları sentetiktir. */
function jobFile(job: Job): PeriodCourseFile & { scores: { studentRow: number; subjectRow: number; score: number }[] } {
  const students: PeriodCourseFile["students"] = [];
  const subjects = new Map<string, PeriodCourseFile["subjects"][number]>();
  const rows: PeriodCourseFile["rows"] = [];
  const scores: { studentRow: number; subjectRow: number; score: number }[] = [];
  let line = 0;
  for (const item of job.items) {
    if (item.status !== "done" || !item.courses?.length) continue;
    students.push({ row: item.line, name: item.studentName ?? "", no: item.studentNo });
    for (const course of item.courses) {
      const key = JSON.stringify([course.code, foldName(course.name)]);
      const subject = subjects.get(key) ?? { row: SUBJECT_ROW_BASE + subjects.size, code: course.code, name: course.name };
      subjects.set(key, subject);
      rows.push({
        row: ++line, studentRow: item.line, subjectRow: subject.row,
        sourceCode: course.code.slice(0, 200), sourceName: course.name.slice(0, 200),
        credit: wholeOrNull(course.credit), coursePeriod: wholeOrNull(course.coursePeriod),
        category: (course.category ?? "").slice(0, 200), session: course.session === null ? "" : String(course.session),
      });
      const score = aolOfficialScore(course.score);
      if (score !== undefined) scores.push({ studentRow: item.line, subjectRow: subject.row, score });
    }
  }
  return { students, subjects: [...subjects.values()], rows, scores };
}

/**
 * Biten (ya da durdurulan) işin önizlemesi; `approval` ile çağrılırsa kaydeder. Dönem dersleri mevcut dönem dersi
 * aktarımının kurallarıyla, puanlar resmî sonuç olarak yazılır. Kaldırma yalnızca bu işte çekilen öğrencilere uygulanır.
 */
export async function importAolSync(ownerId: string, raw: unknown) {
  const input = parse(ImportInput, raw);
  const job = store.jobs.get(ownerId);
  if (!job) throw notFound("Aktarım bulunamadı. Listeyi yeniden yükleyip aktarımı başlatın.");
  if (job.status === "running") throw conflict("Aktarım sürüyor. Bitince kaydedebilirsiniz.");
  const file = jobFile(job);
  if (!file.rows.length) throw invalid("Bu aktarımda ders bilgisi alınan öğrenci yok.");
  const { academicYearId, term } = input;

  return prisma.$transaction(async (tx) => {
    const built = await buildPeriodCoursePreview(ownerId, input, file, tx, true);
    const { preview } = built;
    const studentIds = new Map(preview.studentMatches.map((s) => [s.row, s.id]));
    const subjectRefs = new Map(preview.subjectMatches.map((s) => [s.row, s.create ? `new:${s.row}` : s.id]));
    const studentNames = new Map(preview.studentMatches.map((s) => [s.row, s.name]));
    const subjectInfo = new Map(preview.subjectMatches.map((s) => [s.row, s]));

    const previous = await tx.officialExamResult.findMany({
      where: { academicYearId, term, student: { ownerId }, academicYear: { ownerId } },
      select: { studentId: true, subjectId: true, score: true },
      orderBy: [{ studentId: "asc" }, { subjectId: "asc" }],
    });
    const before = new Map(previous.map((r) => [`${r.studentId}/${r.subjectId}`, r.score]));
    const scoreChanges: { student: string; code: string; subject: string; before: number | null | undefined; after: number; action: "add" | "update" | "same" }[] = [];
    const pendingScores: { studentId: string; subjectRef: string; score: number }[] = [];
    for (const s of file.scores) {
      const studentId = studentIds.get(s.studentRow);
      const subjectRef = subjectRefs.get(s.subjectRow);
      if (!studentId || !subjectRef) continue; // eşleşmeyen öğrenci ya da ders: önizlemede zaten sorun olarak görünür
      const old = before.has(`${studentId}/${subjectRef}`) ? before.get(`${studentId}/${subjectRef}`) : undefined;
      const action = old === undefined ? "add" : old === s.score ? "same" : "update";
      const subject = subjectInfo.get(s.subjectRow);
      if (!subject) continue;
      scoreChanges.push({ student: studentNames.get(s.studentRow) ?? "", code: subject.code, subject: subject.name, before: old, after: s.score, action });
      if (action !== "same") pendingScores.push({ studentId, subjectRef, score: s.score });
    }
    const scoreCounts = { add: 0, update: 0, same: 0 };
    for (const c of scoreChanges) scoreCounts[c.action]++;
    const approval = preview.approval ? digest([preview.approval, previous, pendingScores]) : null;
    const result = {
      ...preview, approval,
      scores: { counts: scoreCounts, changes: scoreChanges },
    };

    if (!input.approval) return { ...result, saved: false };
    if (input.approval !== approval) {
      if (approval && !built.pending.length && !built.removals.length && !pendingScores.length) return { ...result, saved: true };
      throw conflict("Dönem kayıtları ya da eşleştirmeler değişti. Önizlemeyi yenileyin.");
    }
    const createdIds = await applyPeriodCoursePreview(ownerId, input, built, tx);
    for (const { studentId, subjectRef, score } of pendingScores) {
      const subjectId = createdIds.get(subjectRef) ?? subjectRef;
      await tx.officialExamResult.upsert({
        where: { academicYearId_term_studentId_subjectId: { academicYearId, term, studentId, subjectId } },
        create: { academicYearId, term, studentId, subjectId, score },
        update: { score },
      });
    }
    return { ...result, saved: true };
  }, { timeout: 30_000 });
}
