import Link from "next/link";
import { fmtDate, fmtNet, round2 } from "../domain";
import { td, th } from "@/shared/ui/kurum";
import type { studentPeriodExamHistory } from "../internal/period-exams";

export default function StudentPeriodExamHistory({ studentId, courses, focusSubject, focusExam }: {
  studentId: string;
  courses: Awaited<ReturnType<typeof studentPeriodExamHistory>>;
  focusSubject?: string;
  focusExam?: string;
}) {
  return (
    <section id="donem-denemeleri" className="space-y-2">
      <h2 className="text-lg font-semibold">Dönem denemeleri · Ders geçmişi</h2>
      <div className="card divide-y divide-rule">
        {courses.map((course) => {
          const scored = course.attempts.flatMap((attempt) => attempt.score === null ? [] : [attempt.score]);
          const pending = course.attempts.filter((attempt) => attempt.status === "pending").length;
          const delta = scored.length >= 2 ? round2(scored[0] - scored[1]) : null;
          const focused = focusSubject === course.id;
          return <details id={`donem-dersi-${course.id}`} key={`${course.id}:${focused}`} open={focused || undefined} className="scroll-mt-4 p-3">
            <summary className="cursor-pointer font-semibold">
              {course.name} <span className="ml-2 text-sm font-normal text-lead">{scored.length} puanlandı{pending > 0 && ` · ${pending} bekliyor`}</span>
            </summary>
            {delta !== null && <p className="mt-2 text-sm text-lead">Son iki puanlanan deneme arasında <b className="text-graphite">{delta > 0 ? "+" : ""}{fmtNet(delta)} puan</b></p>}
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr>{["Deneme", "Tarih", "Soru", "Puan / 100", "Karne"].map((label) => <th scope="col" className={th} key={label}>{label}</th>)}</tr></thead>
                <tbody className="divide-y divide-rule">
                  {course.attempts.map((attempt) => <tr key={attempt.examId} className={focused && focusExam === attempt.examId ? "bg-paper" : undefined}>
                    <th scope="row" className={`${td} text-left font-medium`}>
                      <Link className="text-brand-600 hover:underline" href={`/kurum/denemeler/${attempt.examId}?student=${studentId}#sonuc`}>{attempt.exam}</Link>
                      {focused && focusExam === attempt.examId && <span className="block text-xs font-normal text-lead">Açtığınız karne</span>}
                    </th>
                    <td className={`${td} whitespace-nowrap`}>{fmtDate(attempt.date)}</td>
                    <td className={td}>{attempt.questions ?? "—"}</td>
                    <td className={`${td} tabular-nums`}>{attempt.score !== null ? fmtNet(attempt.score)
                      : attempt.status === "missing" ? "Soru seti eksik" : attempt.status === "pending" ? "Sonuç bekleniyor" : "İptal"}</td>
                    <td className={td}>{attempt.status === "graded" && <Link className="text-brand-600 hover:underline" href={`/kurum/denemeler/${attempt.examId}/karne/${studentId}`} prefetch={false}>Karneyi aç</Link>}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>
          </details>;
        })}
      </div>
    </section>
  );
}
