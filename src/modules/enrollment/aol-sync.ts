/**
 * AÖL sistemi aktarımı: saf kurallar (istemci ve sunucu için güvenli). Akış ve kararlar: notes/aol-sistem-aktarimi.md.
 * AÖL girişinin kullanıcı adı öğrencinin AÖL okul numarasıdır (T.C. değil).
 */
import { foldName } from "@/modules/catalog";

/** Bir aktarımda en çok öğrenci (öğrenci başına ~10 sn + 1–5 sn bekleme). */
export const AOL_SYNC_MAX_STUDENTS = 300;
/** Öğrenciler arasında rastgele bekleme (sn): siteye art arda, düzenli aralıkla istek gitmesin. */
export const AOL_SYNC_DELAY_SECONDS = [1, 5] as const;
/** Ekrandaki süre tahmini için öğrenci başına giriş + güvenlik kodu + sayfa süresi (sn). */
/** Tahmini süre: giriş + Dönem Dersleri + not dökümü + kredi + sınav giriş belgesi. */
export const AOL_SYNC_SECONDS_PER_STUDENT = 15;

/** AÖL okul numarası: yalnızca rakam. */
export const AOL_SCHOOL_NO = /^\d{3,15}$/;
export const AOL_SCHOOL_NO_MESSAGE = "AÖL okul numarası 3–15 rakam olmalı.";

export type AolCredential = { line: number; studentNo: string; schoolNo: string; password: string };
export type AolCredentialIssue = { line: number; message: string };

/** Kurum öğrenci numarası ("Öğrenci No") ile AÖL okul numarası ayrı sütunlardır; karışmasın diye adlar ayrık tutulur. */
const HEADERS = {
  password: ["Şifre", "Sifre", "Parola", "AÖL Şifre", "AÖL Şifresi"],
  schoolNo: ["Okul No", "Okul Numarası", "AÖL Okul No", "AÖL Okul Numarası", "AÖL No", "AÖL Numarası", "AÖL Öğrenci No", "Kullanıcı Adı"],
  studentNo: ["Öğrenci No", "Kurum Öğrenci No", "Kurum No", "Öğrenci Numarası", "Numara", "No"],
};

/** Excel sayıyı "12345.0" verebilir. */
const cell = (value: unknown) => String(value ?? "").trim().replace(/^(\d+)\.0$/, "$1");

/** Yapıştırılan metin: Excel'den kopyalama sekmeyle, CSV ; ya da , ile ayrılır; elle yazılırsa boşlukla. */
export function rowsFromText(text: string): string[][] {
  const clean = text.replace(/^\ufeff/, "");
  const lines = clean.split(/\r?\n/);
  for (const separator of ["\t", ";", ","]) {
    if (clean.includes(separator)) return lines.map((line) => line.split(separator));
  }
  return lines.map((line) => line.trim().split(/\s+/));
}

/**
 * AÖL bilgisi listesi: başlık satırı varsa sütunlar adından bulunur (Öğrenci No, Okul No ve Şifre). Başlık yoksa
 * sıra Öğrenci No, Okul No, Şifre. Hatalı ve yinelenen satır atlanıp bildirilir.
 */
export function readCredentialRows(matrix: unknown[][]): { credentials: AolCredential[]; issues: AolCredentialIssue[] } {
  const rows = matrix.map((cells, i) => ({ line: i + 1, cells: cells.map(cell) })).filter((r) => r.cells.some(Boolean));
  const issues: AolCredentialIssue[] = [];
  if (!rows.length) return { credentials: [], issues };

  const folded = rows[0].cells.map((c) => foldName(c));
  const find = (names: string[]) => folded.findIndex((c) => names.some((n) => foldName(n) === c));
  let columns = { studentNo: 0, schoolNo: 1, password: 2 };
  let body = rows;
  if (find(HEADERS.password) >= 0) {
    columns = { studentNo: find(HEADERS.studentNo), schoolNo: find(HEADERS.schoolNo), password: find(HEADERS.password) };
    if (columns.schoolNo < 0) return { credentials: [], issues: [{ line: rows[0].line, message: "Okul No (AÖL okul numarası) sütunu bulunamadı." }] };
    body = rows.slice(1);
  } else if (body.length && !/^\d+$/.test(body[0].cells[columns.schoolNo] ?? "")) {
    body = body.slice(1); // tanınmayan başlık satırı
  }

  const credentials: AolCredential[] = [];
  const seen = new Map<string, number>();
  for (const { line, cells } of body) {
    const schoolNo = cells[columns.schoolNo] ?? "";
    const password = cells[columns.password] ?? "";
    const studentNo = columns.studentNo >= 0 ? cells[columns.studentNo] ?? "" : "";
    if (!AOL_SCHOOL_NO.test(schoolNo)) { issues.push({ line, message: `${AOL_SCHOOL_NO_MESSAGE} Satır atlandı.` }); continue; }
    if (!password || password.length > 64) { issues.push({ line, message: `Okul No ${schoolNo}: şifre boş ya da çok uzun; satır atlandı.` }); continue; }
    if (studentNo.length > 40) { issues.push({ line, message: "Öğrenci No çok uzun; satır atlandı." }); continue; }
    const dupe = seen.get(schoolNo);
    if (dupe) { issues.push({ line, message: `Okul No ${schoolNo} ${dupe}. satırda da var; satır atlandı.` }); continue; }
    seen.set(schoolNo, line);
    credentials.push({ line, studentNo, schoolNo, password });
  }
  return { credentials, issues };
}

/** SINAV DURUMU "GİRMEDİ" ise öğrenci sınava girmemiştir (gerçek sayfada görülen değerler: "GİRDİ", boş). */
export function aolAbsent(status: string | null | undefined): boolean {
  return !!status && /G[İI]RMED[İI]/i.test(status.toLocaleUpperCase("tr"));
}

/**
 * AÖL puanı → resmî sonuç puanı. Sınav durumu "girmedi" ise null (resmî sonuçta "G"); sayıysa yuvarlanmış 0–100;
 * boşsa yazılmaz (undefined: sınav henüz yapılmadı ya da sonuç açıklanmadı).
 */
export function aolOfficialScore(score: number | null, status?: string | null): number | null | undefined {
  if (aolAbsent(status)) return null;
  if (score === null || !Number.isFinite(score)) return undefined;
  const rounded = Math.round(score);
  return rounded >= 0 && rounded <= 100 ? rounded : undefined;
}

type TranscriptRow = { code: string; name: string; credit: number | null; score: number | null; examStatus: string | null; term: string; passed: boolean };

/**
 * Not dökümünden bir AÖL döneminin ("2026-1") resmî sonuçları: ders kodu → ad, kredi, puan (girmediyse null).
 * Sonucu olmayan satır (sınavı yapılmamış) alınmaz. Aynı ders dönemde iki kez varsa (ek dönem) başarılı satır, yoksa
 * son satır geçerlidir.
 */
export function transcriptResults(rows: TranscriptRow[], term: string) {
  const out = new Map<string, { code: string; name: string; credit: number | null; score: number | null }>();
  const passed = new Set<string>();
  for (const row of rows) {
    if (row.term !== term) continue;
    const score = aolOfficialScore(row.score, row.examStatus);
    if (score === undefined || (passed.has(row.code) && !row.passed)) continue;
    out.set(row.code, { code: row.code, name: row.name, credit: row.credit, score });
    if (row.passed) passed.add(row.code);
  }
  return out;
}

export type AolSyncItemStatus = "waiting" | "running" | "done" | "failed";
export type AolSyncStatus = "running" | "done" | "cancelled";

export const AOL_ITEM_STATUS_LABELS: Record<AolSyncItemStatus, string> = {
  waiting: "Sırada",
  running: "Çekiliyor",
  done: "Alındı",
  failed: "Alınamadı",
};
