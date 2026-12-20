/**
 * AÖL sistemi aktarımı: saf kurallar (istemci ve sunucu için güvenli). Akış ve kararlar: notes/aol-sistem-aktarimi.md.
 */
import { foldName } from "@/modules/catalog";

/** Bir aktarımda en çok öğrenci (öğrenci başına ~10 sn + 1–5 sn bekleme). */
export const AOL_SYNC_MAX_STUDENTS = 300;
/** Öğrenciler arasında rastgele bekleme (sn): siteye art arda, düzenli aralıkla istek gitmesin. */
export const AOL_SYNC_DELAY_SECONDS = [1, 5] as const;
/** Ekrandaki süre tahmini için öğrenci başına giriş + güvenlik kodu + sayfa süresi (sn). */
export const AOL_SYNC_SECONDS_PER_STUDENT = 10;

export type AolCredential = { line: number; studentNo: string; username: string; password: string };
export type AolCredentialIssue = { line: number; message: string };

const HEADERS = {
  password: ["Şifre", "Sifre", "Parola", "AÖL Şifre", "AÖL Şifresi"],
  username: ["T.C.", "TC", "T.C. No", "T.C. Kimlik No", "TC Kimlik No", "Kimlik No", "Kimlik", "Kullanıcı", "Kullanıcı Adı", "AÖL No", "AÖL Öğrenci No"],
  studentNo: ["Öğrenci No", "Kurum Öğrenci No", "Öğrenci Numarası", "Numara", "No"],
};

/** Excel sayıyı "12345678901.0" verebilir. */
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
 * Öğrenci listesi: başlık satırı varsa sütunlar adından bulunur (Öğrenci No isteğe bağlı, T.C./kullanıcı adı ve Şifre
 * gerekli). Başlık yoksa 2 sütun = T.C., şifre; 3 sütun = Öğrenci No, T.C., şifre. Hatalı ve yinelenen satır atlanıp bildirilir.
 */
export function readCredentialRows(matrix: unknown[][]): { credentials: AolCredential[]; issues: AolCredentialIssue[] } {
  const rows = matrix.map((cells, i) => ({ line: i + 1, cells: cells.map(cell) })).filter((r) => r.cells.some(Boolean));
  const issues: AolCredentialIssue[] = [];
  if (!rows.length) return { credentials: [], issues };

  const folded = rows[0].cells.map((c) => foldName(c));
  const find = (names: string[]) => folded.findIndex((c) => names.some((n) => foldName(n) === c));
  let columns = { studentNo: -1, username: -1, password: -1 };
  let body = rows;
  if (find(HEADERS.password) >= 0) {
    columns = { studentNo: find(HEADERS.studentNo), username: find(HEADERS.username), password: find(HEADERS.password) };
    if (columns.username < 0) return { credentials: [], issues: [{ line: rows[0].line, message: "T.C. (ya da AÖL kullanıcı adı) sütunu bulunamadı." }] };
    body = rows.slice(1);
  } else {
    const width = Math.max(...rows.map((r) => r.cells.filter(Boolean).length));
    columns = width >= 3 ? { studentNo: 0, username: 1, password: 2 } : { studentNo: -1, username: 0, password: 1 };
    // Başlık satırı tanınmadıysa (ör. "Kimlik / Parola"): kullanıcı adı sayı değilse atla
    if (body.length && !/^\d+$/.test(body[0].cells[columns.username] ?? "")) body = body.slice(1);
  }

  const credentials: AolCredential[] = [];
  const seen = new Map<string, number>();
  for (const { line, cells } of body) {
    const username = cells[columns.username] ?? "";
    const password = cells[columns.password] ?? "";
    const studentNo = columns.studentNo >= 0 ? cells[columns.studentNo] ?? "" : "";
    if (!/^\d{5,11}$/.test(username)) { issues.push({ line, message: "T.C. ya da AÖL kullanıcı adı 5–11 rakam olmalı; satır atlandı." }); continue; }
    if (!password || password.length > 64) { issues.push({ line, message: `${maskUsername(username)}: şifre boş ya da çok uzun; satır atlandı.` }); continue; }
    if (studentNo.length > 40) { issues.push({ line, message: "Öğrenci No çok uzun; satır atlandı." }); continue; }
    const dupe = seen.get(username);
    if (dupe) { issues.push({ line, message: `${maskUsername(username)} ${dupe}. satırda da var; bir kez çekilir.` }); continue; }
    seen.set(username, line);
    credentials.push({ line, studentNo, username, password });
  }
  return { credentials, issues };
}

/** Ekranda T.C. kimlik numarası açık gösterilmez: 123*****901. */
export function maskUsername(username: string) {
  if (username.length <= 4) return "*".repeat(username.length);
  const keep = username.length >= 9 ? 3 : 2;
  return username.slice(0, keep) + "*".repeat(username.length - keep * 2) + username.slice(-keep);
}

/**
 * Dönem Dersleri'ndeki puan → resmî sonuç puanı. Sayıysa yuvarlanmış 0–100; boşsa yazılmaz (sınav henüz yapılmadı).
 * "Girmedi" (null) kuralı, SINAV DURUMU sütununun gerçek değerleri görülünce eklenecek (notes/aol-sistem-aktarimi.md).
 */
export function aolOfficialScore(score: number | null): number | undefined {
  if (score === null || !Number.isFinite(score)) return undefined;
  const rounded = Math.round(score);
  return rounded >= 0 && rounded <= 100 ? rounded : undefined;
}

export type AolSyncItemStatus = "waiting" | "running" | "done" | "failed";
export type AolSyncStatus = "running" | "done" | "cancelled";

export const AOL_ITEM_STATUS_LABELS: Record<AolSyncItemStatus, string> = {
  waiting: "Sırada",
  running: "Çekiliyor",
  done: "Alındı",
  failed: "Alınamadı",
};
