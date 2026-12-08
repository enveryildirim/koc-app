import { createHash } from "node:crypto";
import { ASSESSMENT_SCAN_PREFIX, SCAN_PAGE_ROWS, type AssessmentScanPage } from "../scan-layout";
import type { assessmentSheet } from "./assessments";

/** Cetveli değerlendirmeye, kriterlere ve kâğıttaki öğrenci sırasına bağlar. */
export function assessmentScanPages(sheet: NonNullable<Awaited<ReturnType<typeof assessmentSheet>>>): AssessmentScanPage[] {
  const { assessment, students } = sheet;
  const roster = students.map(({ id, no, name, score }) => ({ id, no, name, saved: !!score }));
  const fingerprint = createHash("sha256")
    .update(JSON.stringify([assessment.id, assessment.criteria, roster.map(({ id, no }) => [id, no])]))
    .digest("base64url").slice(0, 22);
  return Array.from({ length: Math.ceil(roster.length / SCAN_PAGE_ROWS) }, (_, page) => ({
    code: `${ASSESSMENT_SCAN_PREFIX}${assessment.id}:${fingerprint}:${page + 1}`,
    students: roster.slice(page * SCAN_PAGE_ROWS, (page + 1) * SCAN_PAGE_ROWS),
  }));
}
