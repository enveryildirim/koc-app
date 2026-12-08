import { normNo } from "@/modules/exams";
import { listStudents } from "@/modules/enrollment/server";

/** Optik okuma için öğrenci numarası → "Ad Soyad (Sınıf)" eşlemesi */
export async function studentsForReading(ownerId: string, studentId?: string | null) {
  const students = await listStudents(ownerId, studentId ? { ids: [studentId] } : {});
  const map = Object.fromEntries(
    students.map((s) => [normNo(s.studentNo), `${s.firstName} ${s.lastName} (${s.classroom?.name ?? (s.external ? "Kurum dışı" : "—")})`]),
  );
  return { students, map };
}
