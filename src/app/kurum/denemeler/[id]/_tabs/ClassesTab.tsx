import { fmtNet, totalQuestions } from "@/modules/exams";
import { th, td } from "@/shared/ui/kurum";
import ExportButton from "@/shared/ui/ExportButton";
import { OutlierBox, OutlierToggle, withOutliers, type OutlierItem } from "@/shared/ui/Outliers";
import type { Exam, Report } from "./types";

/* ----------------------------- Sınıf ortalamaları ---------------------------- */
export default function ClassesTab({ exam, report, base, fileBase, uc }: { exam: Exam; report: Report; base: string; fileBase: string; uc: boolean }) {
  // Düğme açıkken her satır kendi grubunda uç değerleri ayrılmış ortalamayı gösterir (grup küçükse olduğu gibi)
  type Avg = { sections: number[]; total: number; score: number };
  const view = (c: Avg & { trimmed: Avg | null }): Avg => (uc && c.trimmed ? c.trimmed : c);
  const removed = (c: { low: unknown[]; high: unknown[] }) => (uc ? c.low.length + c.high.length : 0);
  const gen = view(report.general);
  const list = [...report.classAvg.values()].sort((a, b) => view(b).total - view(a).total);
  const maxTotal = totalQuestions(exam.secs);
  const outliers: OutlierItem[] = uc
    ? list.flatMap((c) => [
        ...c.low.map((o) => ({ key: o.id, name: o.name, sub: c.name, value: `${fmtNet(o.totalNet)} net`, dir: "low" as const, href: `${base}/karne/${o.id}` })),
        ...c.high.map((o) => ({ key: o.id, name: o.name, sub: c.name, value: `${fmtNet(o.totalNet)} net`, dir: "high" as const, href: `${base}/karne/${o.id}` })),
      ])
    : [];
  const small = list.filter((c) => !c.fences).map((c) => c.name);
  return (
    <>
      <div className="no-print mb-3 flex flex-wrap items-center gap-3">
        <OutlierToggle on={uc} href={withOutliers(`${base}?tab=classes`, !uc)} />
        {uc && (
          <span className="text-[13px] text-lead">
            Her sınıfın uç değerleri kendi içinde ayrıldı.{small.length ? ` ${small.join(", ")}: kişi sayısı az, ayrılmadı.` : ""}
          </span>
        )}
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-paper">
            <tr>
              <th className={th}>Sınıf</th>
              <th className={`${th} text-right`}>Öğrenci</th>
              {exam.secs.map((s) => (
                <th key={s.name} className={`${th} text-right`}>{s.name}</th>
              ))}
              <th className={`${th} text-right`}>Toplam net</th>
              <th className={`${th} text-right`}>Ort. puan</th>
              <th className={th} />
            </tr>
          </thead>
          <tbody className="divide-y divide-rule/70">
            {list.map((c) => {
              const v = view(c);
              return (
                <tr key={c.name}>
                  <td className={`${td} font-semibold`}>{c.name}</td>
                  <td className={`${td} text-right`}>
                    {c.size}
                    {removed(c) > 0 && <div className="text-[11px] font-normal text-lead">{removed(c)} ayrıldı</div>}
                  </td>
                  {v.sections.map((x, i) => (
                    <td key={i} className={`${td} text-right tabular-nums ${x < gen.sections[i] ? "text-red-700" : "text-emerald-700"}`}>{fmtNet(x)}</td>
                  ))}
                  <td className={`${td} text-right font-bold tabular-nums`}>
                    {fmtNet(v.total)}
                    {removed(c) > 0 && <div className="text-[11px] font-normal text-lead">hepsiyle {fmtNet(c.total)}</div>}
                  </td>
                  <td className={`${td} text-right tabular-nums`}>{fmtNet(v.score)}</td>
                  <td className={`${td} w-40`}>
                    <div className="h-2 overflow-hidden rounded bg-mist">
                      <div className="h-full bg-graphite" style={{ width: `${(v.total / maxTotal) * 100}%` }} />
                    </div>
                  </td>
                </tr>
              );
            })}
            <tr className="border-t-2 border-graphite bg-paper font-semibold">
              <td className={td}>Kurum geneli</td>
              <td className={`${td} text-right`}>
                {report.general.n}
                {removed(report.general) > 0 && <div className="text-[11px] font-normal text-lead">{removed(report.general)} ayrıldı</div>}
              </td>
              {gen.sections.map((x, i) => (
                <td key={i} className={`${td} text-right tabular-nums`}>{fmtNet(x)}</td>
              ))}
              <td className={`${td} text-right tabular-nums`}>
                {fmtNet(gen.total)}
                {removed(report.general) > 0 && <div className="text-[11px] font-normal text-lead">hepsiyle {fmtNet(report.general.total)}</div>}
              </td>
              <td className={`${td} text-right tabular-nums`}>{fmtNet(gen.score)}</td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-lead">Yeşil: kurum ortalamasının üstü · Kırmızı: altı · Puanlar tahminidir.</p>
        <ExportButton
          fileName={`${fileBase} - sınıf ortalamaları${uc ? " (uç değerler ayrıldı)" : ""}`}
          headers={["Sınıf", "Öğrenci", ...(uc ? ["Ayrılan uç değer"] : []), ...exam.secs.map((s) => `${s.name} net`), "Toplam net", "Ort. puan"]}
          rows={[
            ...list.map((c) => [c.name, c.size, ...(uc ? [removed(c)] : []), ...view(c).sections, view(c).total, view(c).score]),
            ["Kurum geneli", report.general.n, ...(uc ? [removed(report.general)] : []), ...gen.sections, gen.total, gen.score],
          ]}
        />
      </div>
      <OutlierBox items={outliers} />
    </>
  );
}
