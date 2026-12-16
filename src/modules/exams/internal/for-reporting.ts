/** reporting için: rapora giren denemenin sorgu koşulu. reporting deneme tablolarını kendisi okur (ARCHITECTURE.md kural 3, ADR-0001). */
import type { Prisma } from "@prisma/client";

/**
 * Rapora giren deneme (GLOSSARY.md): ortak deneme ve öğretmen sınavı. Bireysel, dönem ve çalışma kâğıdı girmez.
 * `exam: { ownerId, ...REPORTED_EXAM, … }` biçiminde kullanılır. Saf karşılığı: exams > isReportedExam; ikisi birlikte değişir.
 */
export const REPORTED_EXAM = { targetStudentId: null, personalization: null, purpose: "EXAM" } satisfies Prisma.ExamWhereInput;
