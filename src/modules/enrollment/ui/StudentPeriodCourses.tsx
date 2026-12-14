import Link from "next/link";
import { td, th } from "@/shared/ui/kurum";
import type { studentPeriodCourses } from "../internal/period-courses";

type Courses = Awaited<ReturnType<typeof studentPeriodCourses>>;

export default function StudentPeriodCourses({ courses, period }: { courses: Courses; period?: string }) {
  const keyOf = (course: Courses[number]) => `${course.academicYearId}:${course.term}`;
  const scopes = new Map(courses.map((course) => [keyOf(course), course]));
  const selected = period && scopes.has(period) ? period : scopes.keys().next().value;
  return (
    <section id="donem-dersleri" className="space-y-2">
      <h2 className="text-lg font-semibold">Dönemlik dersler</h2>
      <nav className="no-print flex flex-wrap gap-2" aria-label="Kayıt dönemi">
        {[...scopes].map(([key, course]) => <Link key={key} aria-current={selected === key ? "page" : undefined}
          className={selected === key ? "btn-primary" : "btn-secondary"} href={`?period=${encodeURIComponent(key)}#donem-dersleri`}>
          {course.academicYear.year}–{course.academicYear.year + 1} · {course.term}. dönem
        </Link>)}
      </nav>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr><th className={th}>Ders</th><th className={th}>Ders dönemi</th><th className={th}>Kategori</th><th className={th}>Kredi</th><th className={th}>Oturum</th></tr></thead>
          <tbody className="divide-y divide-rule">
            {courses.filter((course) => keyOf(course) === selected).map((course) => (
              <tr key={course.subjectId}>
                <td className={td}>{course.sourceCode} · {course.subject.name}</td>
                <td className={td}>{course.coursePeriod ?? "—"}</td>
                <td className={td}>{course.category || "—"}</td>
                <td className={td}>{course.credit ?? "—"}</td>
                <td className={td}>{course.session || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
