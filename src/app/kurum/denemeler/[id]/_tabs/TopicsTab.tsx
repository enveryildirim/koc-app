import Link from "next/link";
import { COGNITIVE_HINTS, type CognitiveLevel } from "@/shared/cognitive";
import { levelStats, orderFor, topicStats } from "@/modules/exams";
import { Empty, th, td } from "@/shared/ui/kurum";
import ExportButton from "@/shared/ui/ExportButton";
import ClassFilter from "./ClassFilter";
import type { ClassOption, Exam, Report, ReportRow } from "./types";

/* -------------------------------- Konu analizi ------------------------------- */
export default function TopicsTab({ exam, report, rows, base, fileBase, classes, classId }: { exam: Exam; report: Report; rows: ReportRow[]; base: string; fileBase: string; classes: ClassOption[]; classId: string }) {
  const stats = topicStats(exam.secs, rows).sort((a, b) => a.rate - b.rate);
  const general = classId ? topicStats(exam.secs, report.rows) : stats;
  const genRate = new Map(general.map((g) => [g.section + "|" + g.topic, g.rate]));
  const noTopics = exam.secs.every((s) => !s.topics?.some(Boolean));
  const missingMap = exam.letters.filter((b) => b !== "A" && exam.secs.some((s) => s.topics?.some(Boolean) && !orderFor(s, b)));
  const levels = levelStats(exam.secs, rows);
  const genLevel = new Map((classId ? levelStats(exam.secs, report.rows) : levels).map((l) => [l.level, l.rate]));
  return (
    <>
      {levels.length > 0 && (
        <div className="card mb-4 p-4">
          <h2 className="font-semibold">Bilişsel düzeye göre başarı</h2>
          <p className="mb-3 text-xs text-lead">
            Soruların bilişsel düzeyine göre doğru oranı. Bilgi ile analiz arasındaki fark büyükse öğrenciler ezberde iyi, yorum ve akıl yürütmede zayıf demektir.
          </p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {levels.map((l) => (
              <div key={l.level} className="border-t-2 border-graphite pt-1.5" title={COGNITIVE_HINTS[l.level as CognitiveLevel]}>
                <div className="flex items-baseline justify-between">
                  <span className="text-[13px] font-semibold">{l.level}</span>
                  <span className={`num font-display text-xl font-semibold [font-stretch:85%] ${l.rate < 50 ? "text-red-700" : ""}`}>%{l.rate}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded bg-mist">
                  <div className={`h-full ${l.rate < 50 ? "bg-red-400" : l.rate < 70 ? "bg-amber-400" : "bg-emerald-500"}`} style={{ width: `${l.rate}%` }} />
                </div>
                <div className="mt-0.5 text-xs text-lead">
                  {l.questions} soru{classId ? ` · kurum %${genLevel.get(l.level) ?? "—"}` : ""}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {noTopics ? (
        <Empty>
          Bu denemede sorulara konu atanmamış. <Link className="font-semibold text-brand-600" href={`${base}?tab=key`}>Cevap anahtarı</Link> ekranındaki
          “Konular / kazanımlar” bölümünden ekleyebilirsiniz.
        </Empty>
      ) : (
        <>
          <div className="no-print mb-4 flex flex-wrap items-center gap-2">
            <ClassFilter base={base} tab="topics" classes={classes} classId={classId} />
            <ExportButton
              fileName={`${fileBase} - konu analizi`}
              headers={["Ders", "Konu", "Soru sayısı", "Doğru oranı %", ...(classId ? ["Kurum %"] : [])]}
              rows={stats.map((t) => [t.section, t.topic, t.questions, t.rate, ...(classId ? [genRate.get(t.section + "|" + t.topic) ?? null] : [])])}
            />
          </div>
          {missingMap.length > 0 && (
            <p className="mb-3 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800">
              Bazı bölümlerde {missingMap.join(", ")} kitapçığı soru eşlemesi girilmemiş; bu bölümlerde o kitapçıklı öğrenciler hesaba katılmadı.
            </p>
          )}
          <p className="mb-3 text-sm text-lead">En zayıf konudan en güçlüye sıralı. %50’nin altındaki konular kırmızıdır; tekrar planlamasında öncelik verilebilir.</p>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-paper">
                <tr>
                  <th className={th}>Ders</th>
                  <th className={th}>Konu</th>
                  <th className={`${th} text-right`}>Soru</th>
                  <th className={th}>Doğru oranı</th>
                  {classId && <th className={`${th} text-right`}>Kurum</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/70">
                {stats.map((t) => (
                  <tr key={t.section + t.topic}>
                    <td className={`${td} text-lead`}>{t.section}</td>
                    <td className={`${td} font-medium`}>{t.topic}</td>
                    <td className={`${td} text-right`}>{t.questions}</td>
                    <td className={`${td} w-64`}>
                      <div className="flex items-center gap-2">
                        <div className="h-2.5 flex-1 overflow-hidden rounded bg-mist">
                          <div className={`h-full ${t.rate < 50 ? "bg-red-400" : t.rate < 70 ? "bg-amber-400" : "bg-emerald-500"}`} style={{ width: `${t.rate}%` }} />
                        </div>
                        <span className={`w-10 text-right text-xs font-semibold ${t.rate < 50 ? "text-red-600" : ""}`}>%{t.rate}</span>
                      </div>
                    </td>
                    {classId && <td className={`${td} text-right text-lead`}>%{genRate.get(t.section + "|" + t.topic) ?? "—"}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
