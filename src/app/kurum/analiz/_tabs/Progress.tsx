import Link from "next/link";
import { EXAM_TYPES, fmtDate, fmtNet } from "@/modules/exams";
import { classProgress, examTypesOf } from "@/modules/reporting/server";
import { Empty, td, th } from "@/shared/ui/kurum";
import ExportButton from "@/shared/ui/ExportButton";
import { OutlierToggle } from "@/shared/ui/Outliers";
import LineChart, { SERIES_COLORS } from "@/modules/reporting/ui/LineChart";
import Signed from "./Signed";

/* ================================ Sınıf gelişimi ================================ */

export default async function Progress({ ownerId, type: askedType, section, uc, year }: { ownerId: string; year?: { id: string; startsOn: string; endsOn: string } | null; type?: string; section: string; uc: boolean }) {
  const types = await examTypesOf(ownerId, year);
  if (!types.length) {
    return (
      <Empty>
        Henüz sonucu olan deneme yok. Bu arada{" "}
        <Link href="/kurum/analiz?tab=plan" className="font-semibold text-brand-700">Yıllık plan</Link> ve{" "}
        <Link href="/kurum/raporlar" className="font-semibold text-brand-700">Devamsızlık raporları</Link> sekmelerine bakabilirsiniz.
      </Empty>
    );
  }
  const type = askedType && types.includes(askedType) ? askedType : types[0];
  const p = await classProgress(ownerId, type, section, uc, year);
  const href = (q: Record<string, string>) => {
    const s = new URLSearchParams({ tab: "progress", year: year?.id ?? "all", type, ...(p.section ? { section: p.section } : {}), ...(uc ? { outliers: "1" } : {}), ...q });
    for (const [k, v] of [...s.entries()]) if (!v) s.delete(k);
    return `/kurum/analiz?${s}`;
  };
  const labels = p.exams.map((e) => e.name);
  const max = p.exams.reduce((a, e) => Math.max(a, e.max), 0);
  const metricLabel = p.section ? `${p.section} neti` : "Toplam net";
  const lastIdx = p.exams.length - 1;

  const exportRows = [
    ...p.rows.map((r) => [r.name, ...r.cells.map((c) => c?.net ?? null), ...(p.section ? [] : [r.cells[lastIdx]?.score ?? null])]),
    ["Kurum ortalaması", ...p.total.map((c) => c.net), ...(p.section ? [] : [p.total[lastIdx]?.score ?? null])],
  ];

  return (
    <div className="space-y-4">
      <div className="no-print card flex flex-wrap items-center gap-3 p-4">
        <span className="text-sm font-medium text-lead">Sınav türü</span>
        <div className="flex flex-wrap gap-1">
          {types.map((t) => (
            <Link key={t} href={href({ type: t, section: "" })} className={t === type ? "btn-primary" : "btn-secondary"}>
              {EXAM_TYPES[t]?.label ?? t}
            </Link>
          ))}
        </div>
        <span className="ml-2 text-sm font-medium text-lead">Ders</span>
        <div className="flex flex-wrap gap-1">
          <Link href={href({ section: "" })} className={!p.section ? "btn-primary px-3 py-1.5 text-xs" : "btn-secondary px-3 py-1.5 text-xs"}>Toplam</Link>
          {p.sectionNames.map((n) => (
            <Link key={n} href={href({ section: n })} className={p.section === n ? "btn-primary px-3 py-1.5 text-xs" : "btn-secondary px-3 py-1.5 text-xs"}>
              {n}
            </Link>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <OutlierToggle on={uc} href={href({ outliers: uc ? "" : "1" })} />
          <ExportButton
            fileName={`sinif_gelisimi_${type}${p.section ? "_" + p.section : ""}${uc ? "_uc_degerler_ayrildi" : ""}`}
            headers={["Sınıf", ...p.exams.map((e) => `${e.name} (${fmtDate(e.date)})`), ...(p.section ? [] : ["Son deneme ort. tahmini puan"])]}
            rows={exportRows}
          />
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-paper">
            <tr>
              <th className={`${th} pin`}>Sınıf</th>
              {p.exams.map((e) => (
                <th key={e.id} className={`${th} text-right`}>
                  <Link href={`/kurum/denemeler/${e.id}?tab=classes`} className="hover:text-brand-600">{e.name}</Link>
                  <div className="font-normal normal-case text-lead">{fmtDate(e.date)}</div>
                </th>
              ))}
              <th className={`${th} text-right`}>İlk → son</th>
              {!p.section && <th className={`${th} text-right`}>Son ort. puan</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-rule/70">
            {p.rows.map((r, ri) => {
              const vals = r.cells.map((c) => c?.net ?? null);
              const present = vals.filter((v): v is number => v !== null);
              const change = present.length > 1 ? present[present.length - 1] - present[0] : null;
              return (
                <tr key={r.id}>
                  <td className={`${td} pin font-semibold`}>
                    <i className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: SERIES_COLORS[ri % SERIES_COLORS.length] }} />
                    {r.name}
                  </td>
                  {r.cells.map((c, i) => (
                    <td key={i} className={`${td} text-right tabular-nums`}>
                      {c?.net === null || c === null ? <span className="text-slate-300">—</span> : (
                        <>
                          <b>{fmtNet(c.net)}</b>
                          <Delta now={c.net} prev={prevValue(vals, i)} />
                          <div className="text-[10px] text-lead">
                            {c.n} öğr.
                            {c.removed > 0 && (
                              <Link href={`/kurum/denemeler/${p.exams[i].id}?tab=classes&outliers=1`} className="ml-1 text-amber-700 hover:underline" title="Uç değerler ortalamaya katılmadı; kim olduklarını görmek için tıklayın">
                                · {c.removed} ayrıldı
                              </Link>
                            )}
                          </div>
                        </>
                      )}
                    </td>
                  ))}
                  <td className={`${td} text-right tabular-nums`}>{change === null ? "—" : <Signed v={change} />}</td>
                  {!p.section && <td className={`${td} text-right tabular-nums`}>{netOrDash(r.cells[lastIdx]?.score)}</td>}
                </tr>
              );
            })}
            <tr className="border-t-2 border-graphite bg-paper font-semibold">
              <td className={`${td} pin`}>Kurum ortalaması</td>
              {p.total.map((c, i) => (
                <td key={i} className={`${td} text-right tabular-nums`}>
                  {c.net === null ? "—" : fmtNet(c.net)}
                  {c.net !== null && <Delta now={c.net} prev={prevValue(p.total.map((x) => x.net), i)} />}
                  {c.removed > 0 && <div className="text-[10px] font-normal text-amber-700">{c.removed} ayrıldı</div>}
                </td>
              ))}
              <td className={`${td} text-right tabular-nums`}>
                {(() => {
                  const v = p.total.map((x) => x.net).filter((x): x is number => x !== null);
                  return v.length > 1 ? <Signed v={v[v.length - 1] - v[0]} /> : "—";
                })()}
              </td>
              {!p.section && <td className={`${td} text-right tabular-nums`}>{netOrDash(p.total[lastIdx]?.score)}</td>}
            </tr>
          </tbody>
        </table>
      </div>

      <div className="card p-5">
        <h3 className="mb-2 card-title">{metricLabel} · sınıf ortalamaları</h3>
        <LineChart
          labels={labels}
          max={max}
          series={[
            ...p.rows.map((r) => ({ name: r.name, values: r.cells.map((c) => c?.net ?? null) })),
            { name: "Kurum ortalaması", values: p.total.map((c) => c.net), color: "#475569", dashed: true },
          ]}
        />
      </div>
      <p className="text-xs text-lead">
        Hücreler sınıfın o denemedeki ortalama netidir; ▲/▼ bir önceki denemeye göre değişim.
        {uc && " Uç değerler her sınıfın ve kurumun o denemesinde kendi içinde ayrıldı; 8 kişiden az grupta ayrılmaz."} Tahmini puan, deneme ayarlarındaki taban puan ve ders katsayılarıyla hesaplanır.
      </p>
    </div>
  );
}

/** Değer yoksa (null/undefined) tire. */
function netOrDash(v: number | null | undefined) {
  return v != null ? fmtNet(v) : "—";
}

function prevValue(vals: (number | null)[], i: number) {
  for (let k = i - 1; k >= 0; k--) if (vals[k] !== null) return vals[k];
  return null;
}

function Delta({ now, prev }: { now: number; prev: number | null }) {
  if (prev === null) return null;
  const d = now - prev;
  if (Math.abs(d) < 0.005) return <span className="ml-1 text-xs text-lead">=</span>;
  return <span className={`ml-1 text-xs ${d > 0 ? "text-emerald-700" : "text-red-700"}`}>{d > 0 ? "▲" : "▼"}{fmtNet(Math.abs(d))}</span>;
}
