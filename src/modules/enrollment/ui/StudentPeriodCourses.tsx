import Link from "next/link";
import { td, th } from "@/shared/ui/kurum";
import type { studentPeriodCourses } from "../internal/period-courses";
import { formatOfficialScore, officialOutcome, OFFICIAL_OUTCOME_LABELS } from "../official-results";
import OfficialResultInput from "./OfficialResultInput";

type Courses = Awaited<ReturnType<typeof studentPeriodCourses>>;

/** `results`: "<eğitim yılı id>:<dönem>:<ders id>" → resmî sınav puanı (null: girmedi). `editable`: yönetici elle girer. */
export default function StudentPeriodCourses({ courses, period, results, editable = false }: {
  courses: Courses; period?: string; results?: Map<string, number | null>; editable?: boolean;
}) {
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
          <thead><tr><th className={th}>Ders</th><th className={th}>Ders dönemi</th><th className={th}>Kategori</th><th className={th}>Kredi</th><th className={th}>Oturum</th>{results && <th className={th}>Resmî sınav</th>}</tr></thead>
          <tbody className="divide-y divide-rule">
            {courses.filter((course) => keyOf(course) === selected).map((course) => (
              <tr key={course.subjectId}>
                <td className={td}>{course.sourceCode} · {course.subject.name}</td>
                <td className={td}>{course.coursePeriod ?? "—"}</td>
                <td className={td}>{course.category || "—"}</td>
                <td className={td}>{course.credit ?? "—"}</td>
                <td className={td}>{course.session || "—"}</td>
                {results && <td className={`${td} py-1`}>{(() => {
                  const key = `${course.academicYearId}:${course.term}:${course.subjectId}`;
                  const score = results.has(key) ? results.get(key) ?? null : undefined;
                  if (editable) return <OfficialResultInput academicYearId={course.academicYearId} term={course.term} studentId={course.studentId}
                    subjectId={course.subjectId} label={course.subject.name} initial={score} />;
                  return score === undefined ? "—" : `${formatOfficialScore(score)}${score === null ? "" : ` · ${OFFICIAL_OUTCOME_LABELS[officialOutcome(score)]}`}`;
                })()}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
