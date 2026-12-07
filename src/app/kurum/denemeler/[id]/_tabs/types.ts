import type { examReport, findExam } from "@/modules/exams/server";

export type Exam = NonNullable<Awaited<ReturnType<typeof findExam>>>;
export type Report = NonNullable<Awaited<ReturnType<typeof examReport>>>;
export type ReportRow = Report["rows"][number];
export type ClassOption = { id: string; name: string };
