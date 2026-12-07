import Link from "next/link";
import { fmtDate, fmtNet } from "@/modules/exams";
import { Kpi, th, td } from "@/shared/ui/kurum";
import DeleteResult from "@/modules/exams/ui/DeleteResult";
import ExportButton from "@/shared/ui/ExportButton";
import { OutlierBox, OutlierToggle, withOutliers, type OutlierItem } from "@/shared/ui/Outliers";
import ClassFilter from "./ClassFilter";
import type { ClassOption, Exam, Report, ReportRow } from "./types";

/* -------------------------------- Sıralı liste ------------------------------- */
export default function ResultsTab({ id, exam, report, rows, base, fileBase, classes, classId, uc }: { id: string; exam: Exam; report: Report; rows: ReportRow[]; base: string; fileBase: string; classes: ClassOption[]; classId: string; uc: boolean }) {
  const sel = classId ? report.classAvg.get(classId) : null;
  // Uç değerler seçili grubun (sınıf ya da kurum) içinde; sıra ve yüzdelik dilim değişmez, yalnızca ortalamalar
  const scope = sel ?? report.general;
  const shown = uc && scope.trimmed ? scope.trimmed : scope;
  const removedN = uc ? scope.low.length + scope.high.length : 0;
  const mark = new Map<string, "low" | "high">(uc ? [...scope.low.map((o) => [o.id, "low"] as const), ...scope.high.map((o) => [o.id, "high"] as const)] : []);
  const avgHint = !uc ? undefined : !scope.fences ? `${OUTLIER_NOTE_SMALL}` : removedN ? `${removedN} ayrıldı · hepsiyle ${fmtNet(scope.total)}` : "Uç değer yok";
  // Uç değerler satırlardan hesaplandığı için her biri report.rows içinde bulunur.
  const outliers: OutlierItem[] = [...mark.entries()].flatMap(([rid, dir]) => {
    const r = report.rows.find((x) => x.id === rid);
    return r ? [{ key: rid, name: r.name, sub: r.className, value: `${fmtNet(r.totalNet)} net`, dir, href: `${base}/karne/${rid}` }] : [];
  });
  return (
    <>
    <div className="no-print mb-4 grid grid-cols-2 gap-2 md:grid-cols-4">
      <Kpi label="Katılım" value={rows.length} />
      <Kpi label="Ortalama net" value={fmtNet(shown.total)} hint={avgHint} />
      <Kpi label="Ort. tahmini puan" value={fmtNet(shown.score)} hint={`En yüksek ${fmtNet(Math.max(...rows.map((r) => r.score)))}`} />
      <Kpi label="Net aralığı" value={`${fmtNet(Math.min(...rows.map((r) => r.totalNet)))} – ${fmtNet(Math.max(...rows.map((r) => r.totalNet)))}`} />
    </div>
    <div className="no-print mb-4 flex flex-wrap items-center gap-2">
      <ClassFilter base={base} tab="results" classes={classes} classId={classId} extra={uc ? "&outliers=1" : ""} />
      <OutlierToggle on={uc} href={withOutliers(`${base}?tab=results${classId ? `&class=${classId}` : ""}`, !uc)} />
      <Link href={`${base}/karneler${classId ? `?class=${classId}` : ""}`} className="btn-secondary">Tüm karneleri yazdır</Link>
      <ExportButton
        fileName={`${fileBase} - sıralı liste`}
        headers={[
          "Genel sıra", "Sınıf sırası", "No", "Ad Soyad", "Sınıf", "Kitapçık",
          ...exam.secs.flatMap((s) => [`${s.name} D`, `${s.name} Y`, `${s.name} Net`]),
          "Toplam net", "Tahmini puan", "Yüzdelik %",
        ]}
        rows={rows.map((r) => [
          r.rank, r.classRank, r.studentNo, r.name, r.className, r.booklet,
          ...r.stats.flatMap((s) => [s.d, s.y, s.net]),
          r.totalNet, r.score, r.percentile,
        ])}
      />
    </div>
    <div className="hidden print:block">
      <h1 className="text-xl font-bold">{exam.name} – Sıralı Liste</h1>
      <p className="mb-2 text-sm">{fmtDate(exam.date)}{sel ? ` · ${sel.name}` : ""}</p>
    </div>
    <div className="card overflow-x-auto print:shadow-none print:ring-0">
      <table className="w-full text-xs">
        <thead className="bg-paper">
          <tr>
            <th className={th}>Genel</th>
            <th className={th}>Sınıf</th>
            <th className={th}>No</th>
            <th className={th}>Ad Soyad</th>
            <th className={th}>Şube</th>
            <th className={th}>Kt.</th>
            {exam.secs.map((s) => (
              <th key={s.name} className={`${th} text-center`} colSpan={3}>{s.name}</th>
            ))}
            <th className={`${th} text-right`}>Net</th>
            <th className={`${th} text-right`}>Puan</th>
            <th className={`${th} text-right`} title="Kurum içi yüzdelik dilim">%</th>
            <th className="no-print" />
          </tr>
          <tr className="text-[10px] text-lead">
            <th colSpan={6} />
            {exam.secs.map((s) => (
              <Sub key={s.name} />
            ))}
            <th colSpan={4} />
          </tr>
        </thead>
        <tbody className="divide-y divide-rule/70">
          {rows.map((r) => (
            <tr key={r.id} className="hover:bg-paper">
              <td className={`${td} font-bold`}>{r.rank}</td>
              <td className={td}>{r.classRank}</td>
              <td className={`${td} num`}>{r.studentNo}</td>
              <td className={td}>
                <Link href={`${base}/karne/${r.id}`} className="font-medium hover:text-brand-600">{r.name}</Link>
                {mark.has(r.id) && (
                  <span className={`no-print ml-1.5 whitespace-nowrap text-[11px] font-semibold ${mark.get(r.id) === "low" ? "text-red-700" : "text-emerald-700"}`} title="Uç değer: ortalamaya katılmadı">
                    {mark.get(r.id) === "low" ? "uç ↓" : "uç ↑"}
                  </span>
                )}
              </td>
              <td className={td}>{r.className}</td>
              <td className={td}>{r.booklet}</td>
              {r.stats.map((s, i) => (
                <Cells key={i} s={s} />
              ))}
              <td className={`${td} text-right text-sm font-bold tabular-nums`}>{fmtNet(r.totalNet)}</td>
              <td className={`${td} text-right tabular-nums`}>{fmtNet(r.score)}</td>
              <td className={`${td} text-right tabular-nums text-lead`}>{r.percentile}</td>
              <td className={`${td} no-print text-right`}>
                <DeleteResult url={`/api/org/exams/${id}/results/${r.id}`} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <div className="no-print">
      <OutlierBox items={outliers} note={sel ? `Uç değerler ${sel.name} içinde hesaplandı.` : "Uç değerler kurumun tamamı içinde hesaplandı; sınıf seçerek sınıf içine bakabilirsiniz."} />
    </div>
    </>
  );
}

const OUTLIER_NOTE_SMALL = "Grup küçük, uç değer ayrılmadı";

function Sub() {
  return (
    <>
      <th className="px-1 text-center font-medium">D</th>
      <th className="px-1 text-center font-medium">Y</th>
      <th className="px-1 text-center font-medium">Net</th>
    </>
  );
}

function Cells({ s }: { s: { d: number; y: number; net: number } }) {
  return (
    <>
      <td className="px-1 text-center tabular-nums text-emerald-700">{s.d}</td>
      <td className="px-1 text-center tabular-nums text-red-700">{s.y}</td>
      <td className="px-1 text-center font-semibold tabular-nums">{fmtNet(s.net)}</td>
    </>
  );
}
