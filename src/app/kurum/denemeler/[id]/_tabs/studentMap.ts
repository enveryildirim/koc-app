import { normNo } from "@/modules/exams";
import { classroomsOf, listStudents } from "@/modules/enrollment/server";
import { findCourse } from "@/modules/schedule/server";
import type { ScanClass } from "@/shared/omr/roster";

/** Optik okuma için öğrenci numarası → "Ad Soyad (Sınıf)" eşlemesi */
export async function studentsForReading(ownerId: string, studentId?: string | null) {
  const students = await listStudents(ownerId, studentId ? { ids: [studentId] } : {});
  const map = Object.fromEntries(
    students.map((s) => [normNo(s.studentNo), `${s.firstName} ${s.lastName} (${s.classroom?.name ?? (s.external ? "Kurum dışı" : "—")})`]),
  );
  return { students, map };
}

/**
 * Okutmada eksik formları göstermek için sınıf listeleri. Bir dersin sınavında yalnızca dersin sınıfı (ek üyeleriyle),
 * kurum denemesinde öğrencisi olan bütün sınıflar (ana sınıfa göre; öğrenci tek sınıfta sayılır).
 */
export async function classesForReading(ownerId: string, courseId: string | null, students: Awaited<ReturnType<typeof listStudents>>): Promise<ScanClass[]> {
  const readable = new Set(students.map(({ id }) => id));
  const roster = (list: typeof students) => list.filter(({ id }) => readable.has(id))
    .map((s) => ({ no: normNo(s.studentNo), name: `${s.firstName} ${s.lastName}` }))
    .sort((a, b) => a.name.localeCompare(b.name, "tr"));
  const course = courseId ? await findCourse(ownerId, courseId) : null;
  if (course) return [{ id: course.classroomId, name: course.classroom.name, students: roster(await listStudents(ownerId, { inClass: course.classroomId })) }];
  return (await classroomsOf(ownerId))
    .map(({ id, name }) => ({ id, name, students: roster(students.filter((s) => s.classroomId === id && !s.external)) }))
    .filter((c) => c.students.length)
    .sort((a, b) => a.name.localeCompare(b.name, "tr", { numeric: true }));
}
