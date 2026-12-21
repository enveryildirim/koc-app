import { createHash, randomUUID } from "node:crypto";
import { foldName } from "@/modules/catalog";
import { prisma } from "@/shared/db";
import { conflict, invalid, notFound, tooLarge } from "@/shared/errors";
import { AolError, fetchAolStudent } from "@/shared/aol-web/client";
import { parseAolTerm, type AolCourse, type AolExamSession, type AolTranscriptRow } from "@/shared/aol-web/parse";
import { openToken, sealToken } from "@/shared/secret-token";
import { field, parse, z } from "@/shared/validation";
import {
  AOL_SCHOOL_NO, AOL_SCHOOL_NO_MESSAGE, AOL_SYNC_DELAY_SECONDS, AOL_SYNC_MAX_STUDENTS, aolOfficialScore, readCredentialRows, rowsFromText, transcriptResults,
  type AolCredentialIssue, type AolSyncItemStatus, type AolSyncStatus,
} from "../aol-sync";
import { fullName } from "../names";
import { PRIOR_CREDIT_MAX } from "../official-results";
import { earnedCreditsHere } from "./credits";
import { normStudentNo } from "../studentInput";
import { ImportInput, applyPeriodCoursePreview, buildPeriodCoursePreview, type PeriodCourseFile } from "./period-course-import";
import { readWorkbookSheet } from "./workbook";

/**
 * AÖL sistemi aktarımı (notes/aol-sistem-aktarimi.md).
 *
 * Giriş bilgileri (`StudentAolLogin`): AÖL okul numarası (kurum öğrenci numarasından ayrı, açık saklanır) ve şifre.
 * Şifre AES-256-GCM ile şifreli durur (`aol-login-seal` anahtarı) ve hiçbir yanıtta yoktur.
 *
 * Aktarım: kurum yöneticisi öğrencileri seçer; Dönem Dersleri sayfası sırayla çekilir, sonra önizlenip dönem dersi ve
 * resmî sonuç kayıtlarına yazılır. İş sunucu sürecinin belleğindedir (tek süreç, Dokploy); açılmış şifreler yalnızca
 * kuyrukta durur ve öğrencinin işi bitince silinir. Biten iş JOB_TTL_MS sonra bellekten silinir. Platform genelinde
 * aynı anda tek iş çalışır (AÖL sitesine yük binmesin).
 */
const JOB_TTL_MS = 2 * 60 * 60 * 1000;
const MB = 1024 * 1024;
const SEAL = "aol-login-seal" as const;

// ——— Giriş bilgileri ———

/** Öğrenciler ve AÖL bilgisi durumu (şifresiz). */
export async function aolLoginRoster(ownerId: string) {
  const students = await prisma.student.findMany({
    where: { ownerId },
    select: {
      id: true, studentNo: true, firstName: true, lastName: true, external: true,
      classroom: { select: { name: true } },
      aolLogin: { select: { schoolNo: true, updatedAt: true, lastSyncAt: true, lastSyncError: true, lastAolName: true } },
    },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { id: "asc" }],
  });
  return students.map((s) => ({
    id: s.id, studentNo: s.studentNo, name: fullName(s), classroom: s.classroom?.name ?? (s.external ? "Kurum dışı" : ""),
    login: s.aolLogin && {
      schoolNo: s.aolLogin.schoolNo,
      updatedAt: s.aolLogin.updatedAt.toISOString(),
      lastSyncAt: s.aolLogin.lastSyncAt?.toISOString() ?? null,
      lastSyncError: s.aolLogin.lastSyncError,
      lastAolName: s.aolLogin.lastAolName,
      nameMismatch: !!s.aolLogin.lastAolName && foldName(s.aolLogin.lastAolName) !== foldName(fullName(s)),
    },
  }));
}

const LoginInput = z.object({
  schoolNo: z.string().trim().regex(AOL_SCHOOL_NO, AOL_SCHOOL_NO_MESSAGE),
  password: z.string().min(1, "Şifre gerekli.").max(64, "Şifre en fazla 64 karakter olabilir."),
});

async function storeLogin(studentId: string, schoolNo: string, password: string) {
  const data = {
    schoolNo, passwordSealed: sealToken(password, SEAL),
    lastSyncAt: null, lastSyncError: "", lastAolName: "",
  };
  await prisma.studentAolLogin.upsert({ where: { studentId }, create: { studentId, ...data }, update: data });
}

/** Tek öğrencinin AÖL bilgisini yazar (yenisi eskisinin yerine geçer). */
export async function setAolLogin(ownerId: string, studentId: string, input: unknown) {
  const { schoolNo, password } = parse(LoginInput, input);
  const student = await prisma.student.findFirst({ where: { id: studentId, ownerId }, select: { id: true } });
  if (!student) throw notFound("Öğrenci bulunamadı.");
  await storeLogin(student.id, schoolNo, password);
  return { schoolNo };
}

export async function deleteAolLogin(ownerId: string, studentId: string) {
  await prisma.studentAolLogin.deleteMany({ where: { studentId, student: { ownerId } } });
}

async function readMatrix(form: FormData): Promise<unknown[][]> {
  const upload = form.get("file");
  const text = String(form.get("text") ?? "");
  if (upload instanceof File && upload.size) {
    if (upload.size > 2 * MB) throw tooLarge("Dosya en fazla 2 MB olabilir.");
    if (/\.xlsx$/i.test(upload.name)) return readWorkbookSheet(Buffer.from(await upload.arrayBuffer()), [], "Excel dosyasında sekme yok.");
    const bytes = new Uint8Array(await upload.arrayBuffer());
    try {
      return rowsFromText(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    } catch {
      return rowsFromText(new TextDecoder("windows-1254").decode(bytes)); // Türkçe Windows Excel'in CSV'si
    }
  }
  if (text.trim()) {
    if (text.length > 200_000) throw tooLarge("Liste çok uzun.");
    return rowsFromText(text);
  }
  throw invalid("Listeyi yükleyin ya da yapıştırın.");
}

/**
 * Toplu AÖL bilgisi: her satırda Öğrenci No (kurum), Okul No (AÖL) ve şifre. Öğrenci kurum numarasıyla bulunur; bulunamayan ve hatalı
 * satır atlanıp bildirilir. Bilgisi olan öğrencinin bilgisi yenisiyle değişir.
 */
export async function importAolLogins(ownerId: string, form: FormData) {
  const { credentials, issues } = readCredentialRows(await readMatrix(form));
  if (credentials.length > 2000) throw invalid("Tek seferde en çok 2000 satır yüklenebilir.");
  const students = await prisma.student.findMany({ where: { ownerId }, select: { id: true, studentNo: true } });
  const byNo = new Map<string, string[]>();
  for (const s of students) {
    const key = normStudentNo(s.studentNo);
    byNo.set(key, [...(byNo.get(key) ?? []), s.id]);
  }
  const seen = new Set<string>();
  let saved = 0;
  for (const c of credentials) {
    if (!c.studentNo) { issues.push({ line: c.line, message: `Okul No ${c.schoolNo}: Öğrenci No gerekli; satır atlandı.` }); continue; }
    const ids = byNo.get(normStudentNo(c.studentNo)) ?? [];
    if (ids.length !== 1) {
      issues.push({ line: c.line, message: ids.length ? `Öğrenci No ${c.studentNo} birden çok öğrencide var; satır atlandı.` : `Öğrenci No ${c.studentNo} bulunamadı; satır atlandı.` });
      continue;
    }
    if (seen.has(ids[0])) { issues.push({ line: c.line, message: `Öğrenci No ${c.studentNo} listede birden çok kez var; ilki kaydedildi.` }); continue; }
    seen.add(ids[0]);
    await storeLogin(ids[0], c.schoolNo, c.password);
    saved++;
  }
  issues.sort((a, b) => a.line - b.line);
  return { saved, issues };
}

// ——— Aktarım işi ———

type Item = {
  line: number;
  studentId: string;
  studentNo: string;
  name: string;
  schoolNo: string;
  status: AolSyncItemStatus;
  error?: string;
  aolName?: string;
  term?: string;
  courses?: AolCourse[];
  transcript?: AolTranscriptRow[] | null;
  credits?: { earned: number; required: number | null; remainingRequiredCourses: number | null } | null;
  examSessions?: AolExamSession[] | null;
  warnings?: string[];
};
type Job = {
  id: string;
  ownerId: string;
  status: AolSyncStatus;
  startedAt: Date;
  finishedAt?: Date;
  items: Item[];
  issues: AolCredentialIssue[];
  /** Sıradaki öğrencilerin açılmış giriş bilgileri: işlenen öğrencinin kaydı hemen silinir. */
  queue: Map<number, { schoolNo: string; password: string }>;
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

const StartInput = z.object({ studentIds: field.ids("Aktarılacak öğrencileri seçin.") });

/** Seçilen öğrencilerle işi başlatır ve hemen döner; iş arka planda sürer. */
export async function startAolSync(ownerId: string, input: unknown) {
  expire();
  const { studentIds } = parse(StartInput, input);
  if (studentIds.length > AOL_SYNC_MAX_STUDENTS) throw invalid(`Bir aktarımda en çok ${AOL_SYNC_MAX_STUDENTS} öğrenci çekilebilir.`);
  const busy = running();
  if (busy) throw conflict(busy.ownerId === ownerId ? "Bu birimde süren bir aktarım var." : "Başka bir birimin AÖL aktarımı sürüyor. Birkaç dakika sonra tekrar deneyin.");
  const students = await prisma.student.findMany({
    where: { ownerId, id: { in: studentIds } },
    select: { id: true, studentNo: true, firstName: true, lastName: true, aolLogin: { select: { schoolNo: true, passwordSealed: true } } },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { id: "asc" }],
  });
  if (students.length !== studentIds.length) throw notFound("Seçilen öğrencilerden biri bulunamadı.");
  const issues: AolCredentialIssue[] = [];
  const items: Item[] = [];
  const queue: Job["queue"] = new Map();
  for (const s of students) {
    const password = openToken(s.aolLogin?.passwordSealed, SEAL);
    if (!s.aolLogin || password === null) {
      issues.push({ line: 0, message: `${fullName(s)}: ${s.aolLogin ? "AÖL bilgisi açılamadı (anahtar değişmiş olabilir), yeniden girin" : "AÖL bilgisi yok"}; atlandı.` });
      continue;
    }
    const line = items.length + 1;
    items.push({ line, studentId: s.id, studentNo: s.studentNo, name: fullName(s), schoolNo: s.aolLogin.schoolNo, status: "waiting" });
    queue.set(line, { schoolNo: s.aolLogin.schoolNo, password });
  }
  if (!items.length) throw invalid(issues[0]?.message ?? "Seçilen öğrencilerin AÖL bilgisi yok.");
  const job: Job = { id: randomUUID(), ownerId, status: "running", startedAt: new Date(), issues, items, queue };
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
        const student = await fetchAolStudent(login.schoolNo, login.password);
        Object.assign(item, {
          status: "done", aolName: student.studentName, term: student.term, courses: student.courses,
          transcript: student.transcript, credits: student.credits, examSessions: student.examSessions, warnings: student.warnings,
        });
      } catch (e) {
        item.status = "failed";
        if (e instanceof AolError) item.error = e.message;
        else {
          item.error = "Beklenmeyen bir hata oluştu.";
          console.error("AÖL aktarımı:", e instanceof Error ? e.name : "hata"); // ayrıntı (istek gövdesi) günlüğe yazılmaz
        }
      }
      // Öğrenci listesinde son aktarım sonucu görünsün; öğrenci bu arada silinmiş olabilir
      await prisma.studentAolLogin.updateMany({
        where: { studentId: item.studentId },
        data: { lastSyncAt: new Date(), lastSyncError: item.error ?? "", ...(item.aolName ? { lastAolName: item.aolName } : {}) },
      }).catch(() => undefined);
      if (index < job.items.length - 1) await pause(job, (min + Math.random() * (max - min)) * 1000);
    }
  } finally {
    job.queue.clear();
    if (job.status === "running") job.status = "done";
    for (const item of job.items) if (item.status === "running") item.status = "waiting";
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

/** Birimin son işi (yoksa null): ilerleme ve öğrenci satırları. Şifre yoktur. */
export async function aolSyncStatus(ownerId: string) {
  expire();
  const job = store.jobs.get(ownerId);
  if (!job) return null;
  const terms = new Map<string, number>();
  for (const item of job.items) if (item.term) terms.set(item.term, (terms.get(item.term) ?? 0) + 1);
  const aolTerm = jobTerm(job)?.parsed ?? null;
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
    /** Sonucu olan AÖL dönemleri (not dökümünden ya da Dönem Dersleri'nden), yeniden eskiye */
    resultTerms: resultTerms(job),
    items: job.items.map((full) => {
      const { courses, transcript, credits, examSessions, ...item } = full;
      return {
      ...item,
      hasTranscript: !!transcript,
      nameMismatch: !!item.aolName && foldName(item.aolName) !== foldName(item.name),
      courseCount: courses?.length ?? 0,
      scoreCount: full.term ? itemResults(full, full.term).size : 0,
      earnedCredit: credits?.earned ?? null,
      sessionCount: examSessions?.length ?? 0,
      };
    }),
  };
}

// ——— Kayda aktarma ———

const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const wholeOrNull = (n: number | null) => (n !== null && Number.isInteger(n) && n >= 0 && n < 1000 ? n : null);
const SUBJECT_ROW_BASE = 10_000;

/** Öğrencinin bir AÖL dönemindeki resmî sonuçları: not dökümünden; döküm yoksa (ya da eksikse) Dönem Dersleri'nden. */
function itemResults(item: Item, term: string) {
  const results = item.transcript ? transcriptResults(item.transcript, term) : new Map<string, { code: string; name: string; credit: number | null; score: number | null }>();
  if (item.term === term) {
    for (const c of item.courses ?? []) {
      const score = aolOfficialScore(c.score, c.examStatus);
      if (score !== undefined && !results.has(c.code)) results.set(c.code, { code: c.code, name: c.name, credit: c.credit, score });
    }
  }
  return results;
}

function resultTerms(job: Job) {
  const terms = new Set<string>();
  for (const item of job.items) {
    for (const row of item.transcript ?? []) if (aolOfficialScore(row.score, row.examStatus) !== undefined) terms.add(row.term);
    if (item.term && (item.courses ?? []).some((c) => aolOfficialScore(c.score, c.examStatus) !== undefined)) terms.add(item.term);
  }
  return [...terms].sort().reverse();
}

type JobFile = PeriodCourseFile & { scores: { studentRow: number; subjectRow: number; score: number | null }[] };

/**
 * Biten işi dönem dersi aktarımının dosya biçimine çevirir; satır numaraları sentetiktir. `scoresOf` verilirse dosya
 * o dönemin sonuç alınan dersleridir (puan amacı: ders eşleştirmesi bunlarla yapılır), verilmezse Dönem Dersleri.
 */
function jobFile(job: Job, scoresOf?: string): JobFile {
  const students: PeriodCourseFile["students"] = [];
  const subjects = new Map<string, PeriodCourseFile["subjects"][number]>();
  const rows: PeriodCourseFile["rows"] = [];
  const scores: JobFile["scores"] = [];
  let line = 0;
  const subjectRow = (code: string, name: string) => {
    const key = JSON.stringify([code, foldName(name)]);
    const subject = subjects.get(key) ?? { row: SUBJECT_ROW_BASE + subjects.size, code, name };
    subjects.set(key, subject);
    return subject.row;
  };
  for (const item of job.items) {
    if (item.status !== "done") continue;
    if (scoresOf) {
      const results = [...itemResults(item, scoresOf).values()];
      if (!results.length) continue;
      students.push({ row: item.line, name: item.name, no: item.studentNo });
      for (const r of results) {
        const row = subjectRow(r.code, r.name);
        rows.push({ row: ++line, studentRow: item.line, subjectRow: row, sourceCode: r.code.slice(0, 200), sourceName: r.name.slice(0, 200), credit: wholeOrNull(r.credit), coursePeriod: null, category: "", session: "" });
        scores.push({ studentRow: item.line, subjectRow: row, score: r.score });
      }
      continue;
    }
    if (!item.courses?.length) continue;
    students.push({ row: item.line, name: item.name, no: item.studentNo });
    for (const course of item.courses) {
      rows.push({
        row: ++line, studentRow: item.line, subjectRow: subjectRow(course.code, course.name),
        sourceCode: course.code.slice(0, 200), sourceName: course.name.slice(0, 200),
        credit: wholeOrNull(course.credit), coursePeriod: wholeOrNull(course.coursePeriod),
        category: (course.category ?? "").slice(0, 200), session: course.session === null ? "" : String(course.session),
      });
    }
  }
  return { students, subjects: [...subjects.values()], rows, scores };
}

const AolImportInput = ImportInput.extend({
  mode: z.enum(["courses", "scores"], "Neyin kaydedileceğini seçin.").default("courses"),
  updateCredits: z.boolean().default(true),
});

/** İşte en çok görülen AÖL dönemi ("2026-1"); seçilen kayıt dönemiyle karşılaştırmak için. */
function jobTerm(job: Job) {
  const terms = new Map<string, number>();
  for (const item of job.items) if (item.term) terms.set(item.term, (terms.get(item.term) ?? 0) + 1);
  const common = [...terms].sort((a, b) => b[1] - a[1])[0]?.[0];
  return common ? { label: common, parsed: parseAolTerm(common) } : null;
}

const sessionKey = (s: { session: number; startsAt: string; place: string; district: string; room: string; seat: string; courses: string }) =>
  JSON.stringify([s.session, s.startsAt, s.place, s.district, s.room, s.seat, s.courses]);

/**
 * Biten (ya da durdurulan) işin önizlemesi; `approval` ile çağrılırsa kaydeder. Öğrenci seçimle geldiği için eşleşme
 * kesindir (öğrenci eşleştirmesi istemciden alınmaz). İki amaç vardır:
 * - `courses` (dönem başı): dönem dersleri mevcut dönem dersi aktarımının kurallarıyla yazılır; kaldırma yalnızca bu işte
 *   çekilen öğrencilere uygulanır. Puan yazılmaz. AÖL'deki dönem seçilen kayıt dönemiyle uyuşmazsa uyarı verilir.
 * - `scores` (resmî sınavdan sonra): seçilen kayıt döneminin AÖL sonuçları (not dökümünden; geçmiş dönemler de) resmî
 *   sonuç olarak yazılır; "girmedi" boş puan olur. Dönem derslerine dokunulmaz; katalogda olmayan ders yalnızca
 *   "oluştur" seçilirse kataloğa eklenir, yoksa eşleşmeyen dersin puanı atlanır.
 * İki amaçta da, seçilirse, AÖL toplam kredisi önceki krediye çevrilir (önceki = AÖL toplamı − bu sistemde kazanılan; böylece
 * kredi ekranındaki toplam AÖL'dekine eşit kalır) ve AÖL dönemi seçilen dönemse sınav giriş belgesi oturumları yazılır.
 */
export async function importAolSync(ownerId: string, raw: unknown) {
  const job = store.jobs.get(ownerId);
  if (!job) throw notFound("Aktarım bulunamadı. Öğrencileri seçip aktarımı yeniden başlatın.");
  if (job.status === "running") throw conflict("Aktarım sürüyor. Bitince kaydedebilirsiniz.");
  const parsed = parse(AolImportInput, raw);
  const { mode, academicYearId, term, updateCredits } = parsed;
  const scoresOnly = mode === "scores";
  const year = await prisma.academicYear.findFirst({ where: { id: academicYearId, ownerId }, select: { year: true } });
  if (!year) throw notFound("Eğitim yılı bulunamadı.");
  const label = `${year.year}-${term}`;
  const input = {
    ...parsed,
    students: Object.fromEntries(job.items.map((i) => [i.line, i.studentId])),
    ...(scoresOnly ? { replace: false } : {}),
  };
  const file = jobFile(job, scoresOnly ? label : undefined);
  if (!file.rows.length) {
    throw invalid(scoresOnly ? `Bu aktarımda ${year.year}–${year.year + 1} ${term}. dönem için AÖL'de açıklanmış puan yok.` : "Bu aktarımda ders bilgisi alınan öğrenci yok.");
  }
  const done = job.items.filter((i) => i.status === "done");
  const aolTerm = jobTerm(job);
  const termMismatch = !scoresOnly && aolTerm?.parsed && (aolTerm.parsed.year !== year.year || aolTerm.parsed.term !== term)
    ? `AÖL'deki dönem ${aolTerm.parsed.year}–${aolTerm.parsed.year + 1} ${aolTerm.parsed.term}. dönem; siz ${year.year}–${year.year + 1} ${term}. dönemi seçtiniz.`
    : null;
  const requiredCounts = new Map<number, number>();
  for (const i of done) if (i.credits?.required) requiredCounts.set(i.credits.required, (requiredCounts.get(i.credits.required) ?? 0) + 1);
  const aolRequiredCredit = [...requiredCounts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  return prisma.$transaction(async (tx) => {
    const built = await buildPeriodCoursePreview(ownerId, input, file, tx, true);
    const studentIds = new Map(built.preview.studentMatches.map((s) => [s.row, s.id]));
    const subjectRefs = new Map(built.preview.subjectMatches.map((s) => [s.row, s.create ? `new:${s.row}` : s.id]));
    const studentNames = new Map(built.preview.studentMatches.map((s) => [s.row, s.name]));
    const subjectInfo = new Map(built.preview.subjectMatches.map((s) => [s.row, s]));

    // Resmî puanlar
    const previous = scoresOnly ? await tx.officialExamResult.findMany({
      where: { academicYearId, term, student: { ownerId }, academicYear: { ownerId } },
      select: { studentId: true, subjectId: true, score: true },
      orderBy: [{ studentId: "asc" }, { subjectId: "asc" }],
    }) : [];
    const before = new Map(previous.map((r) => [`${r.studentId}/${r.subjectId}`, r.score]));
    const scoreChanges: { student: string; code: string; subject: string; before: number | null | undefined; after: number | null; action: "add" | "update" | "same" }[] = [];
    const pendingScores: { studentId: string; subjectId: string; score: number | null }[] = [];
    const skipped = new Set<number>();
    for (const s of file.scores) {
      const studentId = studentIds.get(s.studentRow);
      const subjectId = subjectRefs.get(s.subjectRow);
      const subject = subjectInfo.get(s.subjectRow);
      if (!studentId || !subject) continue;
      if (!subjectId) { skipped.add(s.subjectRow); continue; }
      const old = before.has(`${studentId}/${subjectId}`) ? before.get(`${studentId}/${subjectId}`) : undefined;
      const action = old === undefined ? "add" : old === s.score ? "same" : "update";
      scoreChanges.push({ student: studentNames.get(s.studentRow) ?? "", code: subject.code, subject: subject.name, before: old, after: s.score, action });
      if (action !== "same") pendingScores.push({ studentId, subjectId, score: s.score });
    }
    const scoreCounts = { add: 0, update: 0, same: 0 };
    for (const c of scoreChanges) scoreCounts[c.action]++;

    // Kredi: AÖL toplamı (önizlemede bugünkü kayıtlarla; kayıtta yazılanlardan sonra yeniden hesaplanır)
    const creditItems = updateCredits ? done.filter((i): i is Item & { credits: NonNullable<Item["credits"]> } => !!i.credits) : [];
    const priorNow = new Map((await tx.student.findMany({ where: { ownerId, id: { in: creditItems.map((i) => i.studentId) } }, select: { id: true, priorCredit: true } })).map((s) => [s.id, s.priorCredit]));
    const earnedNow = await earnedCreditsHere(tx, ownerId, creditItems.map((i) => i.studentId));
    const priorFor = (i: (typeof creditItems)[number], earned: Map<string, number>) => Math.min(PRIOR_CREDIT_MAX, Math.max(0, i.credits.earned - (earned.get(i.studentId) ?? 0)));
    const creditChanges = creditItems.filter((i) => priorNow.has(i.studentId) && priorNow.get(i.studentId) !== priorFor(i, earnedNow));

    // Sınav giriş belgesi: yalnızca AÖL dönemi seçilen dönemse
    // Belge yayımlanmadıysa (oturum yok) kayıtlı oturumlara dokunulmaz
    const sessionItems = done.filter((i): i is Item & { examSessions: AolExamSession[] } => i.term === label && !!i.examSessions?.length);
    const storedSessions = await tx.studentExamSession.findMany({
      where: { academicYearId, term, studentId: { in: sessionItems.map((i) => i.studentId) }, student: { ownerId } },
      orderBy: [{ studentId: "asc" }, { session: "asc" }],
    });
    const rowsOf = (i: (typeof sessionItems)[number]) => i.examSessions.map((x) => ({
      session: x.session, startsAt: x.startsAt, place: x.place.slice(0, 300), district: x.district.slice(0, 200), room: x.room.slice(0, 50), seat: x.seat.slice(0, 50),
      courses: JSON.stringify(x.courses.slice(0, 50)),
    }));
    const sessionChanges = sessionItems.filter((i) => {
      const old = storedSessions.filter((r) => r.studentId === i.studentId).map(sessionKey).join("|");
      return old !== rowsOf(i).map(sessionKey).join("|");
    });

    let preview = built.preview;
    let approval: string | null;
    const extras = [creditChanges.map((i) => [i.studentId, i.credits.earned]), sessionChanges.map((i) => [i.studentId, rowsOf(i).map(sessionKey)])];
    if (scoresOnly) {
      // Puan amacında yalnızca ders eşleşmesi bildirilir ve engel değildir: eşleşmeyen dersin puanı atlanır
      const issues = built.preview.issues.flatMap((issue) => {
        if (!subjectInfo.has(issue.row)) return [];
        return [skipped.has(issue.row) ? { ...issue, message: `${issue.message} Bu dersin puanı kaydedilmez.`, blocking: false } : { ...issue, blocking: false }];
      });
      preview = { ...built.preview, issues, counts: { add: 0, update: 0, same: 0, remove: 0 }, changes: [] };
      approval = pendingScores.length || creditChanges.length || sessionChanges.length ? digest([ownerId, academicYearId, term, previous, pendingScores, [...built.newSubjects], extras]) : null;
    } else {
      approval = built.preview.approval ? digest([built.preview.approval, extras]) : null;
    }
    const result = {
      ...preview, mode, approval, termMismatch, label,
      scores: { counts: scoreCounts, changes: scoreChanges },
      credits: { students: creditItems.length, changes: creditChanges.length, aolRequired: aolRequiredCredit },
      sessions: { students: sessionItems.length, changes: sessionChanges.length },
      warnings: done.flatMap((i) => (i.warnings ?? []).map((w) => `${i.name}: ${w}`)),
    };

    if (!parsed.approval) return { ...result, saved: false };
    if (parsed.approval !== approval) {
      const nothing = !pendingScores.length && !creditChanges.length && !sessionChanges.length && (scoresOnly || (!!approval && !built.pending.length && !built.removals.length));
      if (nothing) return { ...result, saved: true };
      throw conflict(scoresOnly ? "Resmî sonuçlar ya da eşleştirmeler değişti. Önizlemeyi yenileyin." : "Dönem kayıtları ya da eşleştirmeler değişti. Önizlemeyi yenileyin.");
    }
    if (scoresOnly) {
      // Katalogda olmayan (ör. geçmiş dönem) dersler seçilirse oluşturulur; dönem dersi kaydı yazılmaz
      const created = await applyPeriodCoursePreview(ownerId, input, { pending: [], removals: [], newSubjects: built.newSubjects }, tx);
      for (const pending of pendingScores) {
        const { studentId, score } = pending;
        const subjectId = created.get(pending.subjectId) ?? pending.subjectId;
        await tx.officialExamResult.upsert({
          where: { academicYearId_term_studentId_subjectId: { academicYearId, term, studentId, subjectId } },
          create: { academicYearId, term, studentId, subjectId, score },
          update: { score },
        });
      }
    } else {
      await applyPeriodCoursePreview(ownerId, input, built, tx);
    }
    if (creditItems.length) {
      const earned = await earnedCreditsHere(tx, ownerId, creditItems.map((i) => i.studentId));
      for (const i of creditItems) await tx.student.updateMany({ where: { id: i.studentId, ownerId }, data: { priorCredit: priorFor(i, earned) } });
    }
    for (const i of sessionChanges) {
      await tx.studentExamSession.deleteMany({ where: { studentId: i.studentId, academicYearId, term } });
      for (const row of rowsOf(i)) await tx.studentExamSession.create({ data: { studentId: i.studentId, academicYearId, term, ...row } });
    }
    return { ...result, saved: true };
  }, { timeout: 30_000 });
}
