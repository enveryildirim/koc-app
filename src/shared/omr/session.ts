import type { ScanResult } from "./scan";

export type ScanOutcome =
  | { key: string; status: "saved"; version: string }
  | { key: string; status: "existing"; version: string }
  | { key: string; status: "student" | "booklet" | "answers" | "duplicate" | "form" };

export type Sheet = {
  number: number;
  fileName: string;
  status: "queued" | "reading" | "done" | "retry" | "saved" | "kept";
  image?: { url: string; width: number; height: number };
  /** Kâğıttaki ad satırının küçük kesiti (data URL): öğrencisi belirsiz form listede elle yazılan adla tanınır. */
  nameStrip?: string;
  scan?: ScanResult;
  studentNo: string;
  studentConfirmed?: boolean;
  orientationConfirmed?: boolean;
  booklet: string;
  answers: number[][];
  reviewed: number[];
  replace?: string;
  /** Öğrencisi bulunamayan formun, cevapları aynı görünen önceki formun numarası. */
  sameAs?: number;
  error?: string;
};

export type ScanState = Exclude<Sheet["status"], "done"> | "ready" | "review";

export const DUPLICATE_STUDENT = "Aynı öğrenciye ait birden fazla form var";

export function scanNumber(value: string) {
  const digits = value.trim();
  return /^\d+$/.test(digits) ? digits.replace(/^0+(?=\d)/, "") : "";
}

export function pendingQuestions(sheet: Sheet) {
  return sheet.scan?.questions.flatMap((question, index) => (
    (question.status === "uncertain" || question.status === "multiple") && !sheet.reviewed.includes(index) ? [index] : []
  )) ?? [];
}

export function reviewIssues(sheet: Sheet, options: { students: Record<string, string>; booklets: readonly string[]; versions: Record<string, string>; counts: Map<string, number>; personal: boolean }) {
  const no = scanNumber(sheet.studentNo);
  const issues: string[] = [];
  if (sheet.sameAs && !Object.hasOwn(options.students, no)) issues.push(`${sheet.sameAs}. formla aynı görünüyor; aynı kâğıtsa kaldırın`);
  if (sheet.scan?.studentSource === "id" && !Object.hasOwn(options.students, scanNumber(sheet.scan.studentNo))) issues.push("Kimlik şeridi farklı bir öğrenciye ait");
  else if (!no || !Object.hasOwn(options.students, no)) issues.push("Öğrenci eşleşmedi");
  else if (!sheet.studentConfirmed && (sheet.scan?.studentIssue || (options.personal && sheet.scan?.studentSource !== "id"))) issues.push("Öğrenci numarasını doğrulayın");
  if (!options.booklets.includes(sheet.booklet)) issues.push("Kitapçık seçin");
  if (sheet.scan && !sheet.scan.oriented && !sheet.orientationConfirmed) issues.push("Form yönünü doğrulayın");
  const pending = pendingQuestions(sheet).length;
  if (pending) issues.push(`${pending} soruyu kontrol edin`);
  if ((options.counts.get(no) ?? 0) > 1) issues.push(DUPLICATE_STUDENT);
  if (options.versions[no] && options.versions[no] !== sheet.replace) issues.push("Kayıtlı sonuç var");
  if (sheet.error) issues.push(sheet.error);
  return issues;
}

/** Kesin okunan cevaplar; öğretmene sorulan soru null. Kaydedilmiş formda okuma tutulmaz, kaydedilen cevaplara bakılır. */
function certainAnswers(sheet: Sheet) {
  if (!sheet.scan) return sheet.answers.map((marks) => marks.join());
  return sheet.scan.questions.map(({ marked, status }) => status === "ok" || status === "blank" ? marked.join() : null);
}

/**
 * İki okuma aynı kâğıttan mı? Kesin okunan hiçbir cevap çelişmemeli. `evidence`: ayrıca yeterince ortak işaret olmalı
 * (iki boş kâğıt "aynı" sayılmasın).
 */
function sameReading(a: Sheet, b: Sheet, evidence: boolean) {
  const x = certainAnswers(a);
  const y = certainAnswers(b);
  if (x.length !== y.length || (a.booklet && b.booklet && a.booklet !== b.booklet)) return false;
  if (x.some((marks, i) => marks !== null && y[i] !== null && marks !== y[i])) return false;
  const shared = x.filter((marks, i) => marks && marks === y[i]).length;
  return !evidence || shared >= Math.min(5, Math.ceil(x.length / 2));
}

/**
 * Yeni okunan form daha önce okutulduysa o form; listeye ikinci kez eklenmez. Yalnızca numarası kesin okunan ve listede
 * bulunan öğrencide çalışır. Cevaplar çelişiyorsa null: iki okuma da kalır, hangisinin doğru olduğuna öğretmen karar verir
 * (iki öğrenci aynı numarayı kodlamış olabilir).
 */
export function repeatOf(sheet: Sheet, sheets: Sheet[], students: Record<string, string>) {
  const no = scanNumber(sheet.studentNo);
  if (!sheet.scan || sheet.scan.studentIssue || !no || !Object.hasOwn(students, no)) return null;
  const printed = sheet.scan.studentSource === "id";
  return sheets.find((other) => other.number !== sheet.number && (other.status === "done" || other.status === "saved")
    && scanNumber(other.studentNo) === no && sameReading(sheet, other, !printed)) ?? null;
}

/**
 * Öğrencisi bulunamayan formla aynı görünen, yine öğrencisi bulunamamış form. Birleştirilmez, yalnızca söylenir:
 * numara yoksa cevapları aynı olan iki ayrı öğrenci ayırt edilemez.
 */
export function lookalikeOf(sheet: Sheet, sheets: Sheet[], students: Record<string, string>) {
  if (Object.hasOwn(students, scanNumber(sheet.studentNo))) return null;
  return sheets.find((other) => other.number !== sheet.number && other.status === "done" && other.scan?.studentNo === sheet.scan?.studentNo
    && sameReading(sheet, other, true)) ?? null;
}

/** İki formda cevabı farklı olan soru sayısı. */
export function differentAnswers(a: Sheet, b: Sheet) {
  return a.answers.filter((marks, i) => marks.join() !== (b.answers[i] ?? []).join()).length;
}
