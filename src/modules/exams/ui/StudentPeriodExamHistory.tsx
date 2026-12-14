import Link from "next/link";
import { fmtDate } from "../domain";
import type { studentPeriodExamHistory } from "../internal/period-exams";

export default function StudentPeriodExamHistory({ studentId, courses }: { studentId: string; courses: Awaited<ReturnType<typeof studentPeriodExamHistory>> }) {
  return (
    <section id="donem-denemeleri" className="space-y-2">
      <h2 className="text-lg font-semibold">Dönem denemeleri · Ders geçmişi</h2>
      <div className="card divide-y divide-rule">
        {courses.map((course) => <details key={course.id} className="p-3">
          <summary className="cursor-pointer font-semibold">{course.name} · {course.attempts.length} deneme</summary>
          <ul className="mt-2 divide-y divide-rule">
            {course.attempts.map((attempt) => <li className="flex flex-wrap justify-between gap-2 py-2 text-sm" key={attempt.examId}>
              <Link className="text-brand-600 hover:underline" href={`/kurum/denemeler/${attempt.examId}?student=${studentId}#sonuc`}>{attempt.exam} · {fmtDate(attempt.date)}</Link>
              <span>{attempt.status === "missing" ? "Soru seti eksik" : attempt.status === "pending" ? `${attempt.questions} soru · Sonuç bekleniyor` :
                `${attempt.questions} soru · ${attempt.score === null ? "İptal" : `${attempt.score}/100`}`}</span>
            </li>)}
          </ul>
        </details>)}
      </div>
    </section>
  );
}
