import Link from "next/link";
import { COGNITIVE_HINTS, type CognitiveLevel } from "@/shared/cognitive";
import { levelStats, orderFor, topicStatKey, topicStats, type TopicStat } from "@/modules/exams";
import { Empty, th, td } from "@/shared/ui/kurum";
import ExportButton from "@/shared/ui/ExportButton";
import { OutlierToggle, withOutliers } from "@/shared/ui/Outliers";
import ClassFilter from "./ClassFilter";
import type { ClassOption, Exam, Report, ReportRow } from "./types";

/* -------------------------------- Konu analizi ------------------------------- */
export default function TopicsTab({ exam, report, rows: allRows, base, fileBase, classes, classId, uc }: { exam: Exam; report: Report; rows: ReportRow[]; base: string; fileBase: string; classes: ClassOption[]; classId: string; uc: boolean }) {
  const options = { byOutcome: true, includeUnassigned: true };
  // Uç değerler (düğme açıkken) madde analizindeki gibi oranlara katılmaz; kurum karşılaştırması da kurumun uç değerleri ayrılarak
  const scopeA = classId ? report.classAvg.get(classId) : report.general;
  const outIds = new Set(uc && scopeA ? [...scopeA.low, ...scopeA.high].map((o) => o.id) : []);
  const genOut = new Set(uc ? [...report.general.low, ...report.general.high].map((o) => o.id) : []);
  const rows = allRows.filter((r) => !outIds.has(r.id));
  const generalRows = report.rows.filter((r) => !genOut.has(r.id));
  const stats = topicStats(exam.secs, rows, options).sort((a, b) => Number(b.total > 0) - Number(a.total > 0) || a.rate - b.rate);
  const general = classId ? topicStats(exam.secs, generalRows, options) : stats;
  const genRate = new Map(general.flatMap((g) => g.total ? [[topicStatKey(g), g.rate] as const] : []));
  const linked = stats.filter((t) => t.outcomeId);
  const unlinked = stats.filter((t) => !t.outcomeId);
  const unlinkedCount = unlinked.reduce((sum, t) => sum + t.questions, 0);
  const hasLegacyTopics = unlinked.some((t) => t.topic);
  const missingMap = exam.letters.filter((b) => b !== "A" && exam.secs.some((s) => !orderFor(s, b)));
  const questionNumbers = new Map<string, number[]>();
  let offset = 0;
  for (const s of exam.secs) {
    for (let i = 0; i < s.count; i++) {
      const key = topicStatKey({ section: s.name, topic: s.topics?.[i]?.trim() ?? "", outcomeId: s.outcomeIds?.[i] || undefined });
      const list = questionNumbers.get(key);
      if (list) list.push(offset + i + 1);
      else questionNumbers.set(key, [offset + i + 1]);
    }
    offset += s.count;
  }
  const levels = levelStats(exam.secs, rows);
  const genLevel = new Map((classId ? levelStats(exam.secs, generalRows) : levels).map((l) => [l.level, l.rate]));
  return (
    <>
      {levels.length > 0 && (
        <div className="card mb-4 p-4">
          <h2 className="card-title">Bilişsel düzeye göre başarı</h2>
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
      {linked.length === 0 && !hasLegacyTopics && (
        <Empty>
          Bu denemede sorulara konu atanmamış. <Link className="font-semibold text-brand-600" href={`${base}?tab=key`}>Cevap anahtarı</Link> ekranındaki
          “Konular / kazanımlar” bölümünden ekleyebilirsiniz.
        </Empty>
      )}
      {stats.length > 0 && (
        <div className="mt-3">
          <div className="no-print mb-4 flex flex-wrap items-center gap-2">
            <ClassFilter base={base} tab="topics" classes={classes} classId={classId} extra={uc ? "&outliers=1" : ""} />
            <OutlierToggle on={uc} href={withOutliers(`${base}?tab=topics${classId ? `&class=${classId}` : ""}`, !uc)} />
            {uc && (
              <span className="text-[13px] text-lead">
                {!scopeA?.fences ? "Grup küçük, ayrılmadı." : outIds.size ? `${outIds.size} uç değer oranlara katılmadı: ${[...scopeA.low, ...scopeA.high].map((o) => o.name).join(", ")}.` : "Uç değer yok."}
              </span>
            )}
            <ExportButton
              fileName={`${fileBase} - konu analizi${outIds.size ? " (uç değerler ayrıldı)" : ""}`}
              headers={["Ders", "Konu", "Soru sayısı", "Doğru oranı %", "Kazanım bağı", ...(classId ? ["Kurum %"] : [])]}
              rows={stats.map((t) => [t.section, topicLabel(t), t.questions, t.total ? t.rate : null, t.outcomeId ? "Var" : "Yok", ...(classId ? [genRate.get(topicStatKey(t)) ?? null] : [])])}
            />
          </div>
          {missingMap.length > 0 && (
            <p className="mb-3 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800">
              Bazı bölümlerde {missingMap.join(", ")} kitapçığı soru eşlemesi girilmemiş; bu bölümlerde o kitapçıklı öğrenciler hesaba katılmadı.
            </p>
          )}
          {linked.length > 0 && <TopicTable stats={linked} genRate={classId ? genRate : undefined} questionNumbers={questionNumbers} />}
          {unlinkedCount > 0 && (
            <details className="card mt-3" open>
              <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">Kazanım bağı olmayan {unlinkedCount} soru</summary>
              <TopicTable stats={unlinked} genRate={classId ? genRate : undefined} questionNumbers={questionNumbers} />
            </details>
          )}
        </div>
      )}
    </>
  );
}

const topicLabel = (t: TopicStat) => t.topic || (t.outcomeId ? "Kazanım" : "Konu girilmemiş");

function TopicTable({ stats, genRate, questionNumbers }: { stats: TopicStat[]; genRate?: Map<string, number>; questionNumbers: Map<string, number[]> }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-paper">
          <tr>
            <th className={th}>Ders</th>
            <th className={th}>Konu</th>
            <th className={`${th} text-right`}>Soru</th>
            <th className={th}>Doğru oranı</th>
            {genRate && <th className={`${th} text-right`}>Kurum</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-rule/70">
          {stats.map((t) => {
            const key = topicStatKey(t);
            const institutionRate = genRate?.get(key);
            const color = t.questions === 1 ? "bg-graphite/60" : t.rate < 50 ? "bg-red-400" : t.rate < 70 ? "bg-amber-400" : "bg-emerald-500";
            return (
              <tr key={key}>
                <td className={`${td} text-lead`}>{t.section}</td>
                <td className={td}>
                  <details>
                    <summary className="cursor-pointer font-medium">{topicLabel(t)}</summary>
                    <div className="mt-1 text-xs text-lead">A kitapçığındaki sorular · {questionNumbers.get(key)?.join(", ")}</div>
                  </details>
                </td>
                <td className={`${td} text-right`}>
                  {t.questions === 1 ? <span className="text-xs text-lead">1 soruyla ölçüldü</span> : t.questions}
                </td>
                <td className={`${td} min-w-24 sm:w-48`}>
                  {t.total ? (
                    <div className="flex items-center gap-2" title={`${t.correct}/${t.total} doğru`}>
                      <div className="h-2.5 flex-1 overflow-hidden rounded bg-mist">
                        <div className={`h-full ${color}`} style={{ width: `${t.rate}%` }} />
                      </div>
                      <span className="w-10 text-right text-xs font-semibold">%{t.rate}</span>
                    </div>
                  ) : "—"}
                </td>
                {genRate && <td className={`${td} text-right text-lead`}>{institutionRate === undefined ? "—" : `%${institutionRate}`}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
