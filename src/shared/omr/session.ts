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
  scan?: ScanResult;
  studentNo: string;
  studentConfirmed?: boolean;
  orientationConfirmed?: boolean;
  booklet: string;
  answers: number[][];
  reviewed: number[];
  replace?: string;
  error?: string;
};

export type ScanState = Exclude<Sheet["status"], "done"> | "ready" | "review";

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
  if (sheet.scan?.studentSource === "id" && !Object.hasOwn(options.students, scanNumber(sheet.scan.studentNo))) issues.push("Kimlik şeridi farklı bir öğrenciye ait");
  else if (!no || !Object.hasOwn(options.students, no)) issues.push("Öğrenci eşleşmedi");
  else if (!sheet.studentConfirmed && (sheet.scan?.studentIssue || (options.personal && sheet.scan?.studentSource !== "id"))) issues.push("Öğrenci numarasını doğrulayın");
  if (!options.booklets.includes(sheet.booklet)) issues.push("Kitapçık seçin");
  if (sheet.scan && !sheet.scan.oriented && !sheet.orientationConfirmed) issues.push("Form yönünü doğrulayın");
  const pending = pendingQuestions(sheet).length;
  if (pending) issues.push(`${pending} soruyu kontrol edin`);
  if ((options.counts.get(no) ?? 0) > 1) issues.push("Aynı öğrenciye ait birden fazla form var");
  if (options.versions[no] && options.versions[no] !== sheet.replace) issues.push("Kayıtlı sonuç var");
  if (sheet.error) issues.push(sheet.error);
  return issues;
}
