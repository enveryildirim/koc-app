import Link from "next/link";
import { classroomsOf } from "@/modules/enrollment/server";
import { successScores } from "@/modules/reporting/server";
import { DIM_KEYS, dimDetail, LEVELS, SCORE_DIMS, SCORE_RULES } from "@/modules/reporting";
import { DimBars, ScoreBadge, ScoreDelta } from "@/modules/reporting/ui/score/ScoreParts";
import ScoreSettingsForm from "@/modules/reporting/ui/score/ScoreSettingsForm";
import { Empty, Kpi, td, th } from "@/shared/ui/kurum";
import ExportButton from "@/shared/ui/ExportButton";

/* ================================= Başarı Skoru ================================= */

const LEVEL_FILTERS = [
  { key: "", label: "Tümü" },
  { key: "RISK", label: LEVELS.RISK.label },
  { key: "WATCH", label: LEVELS.WATCH.label },
  { key: "GOOD", label: LEVELS.GOOD.label },
];

/** `manager`: ağırlık ve eşik ayarları yalnız kurum yöneticisine açık. */
export default async function Score({ ownerId, classId, level, manager }: { ownerId: string; classId: string; level: string; manager: boolean }) {
  const classes = await classroomsOf(ownerId);
  const cls = classes.find((c) => c.id === classId)?.id ?? "";
  const r = await successScores(ownerId, { classroomId: cls || undefined });
  const lv = LEVEL_FILTERS.some((f) => f.key === level) ? level : "";
  const rows = lv ? r.rows.filter((x) => x.level === lv) : r.rows;
  const scored = r.rows.filter((row) => row.score !== null).length;
  const className = classes.find((c) => c.id === cls)?.name;
  const href = (q: Record<string, string>) => {
    const s = new URLSearchParams({ tab: "score", class: cls, level: lv, ...q });
    for (const [k, v] of [...s.entries()]) if (!v) s.delete(k);
    return `/kurum/analiz?${s}`;
  };
  const chip = (on: boolean) => (on ? "btn-primary px-3 py-1.5 text-xs" : "btn-secondary px-3 py-1.5 text-xs");

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Ortalama skor" value={r.average ?? "—"} hint={`${scored}/${r.rows.length} öğrenci için hesaplandı`} />
        <Kpi label="Skoru hesaplanamayan" value={r.rows.length - scored} hint={`${SCORE_RULES.minDims} boyuttan az ölçüm var`} />
        <Kpi label={LEVELS.GOOD.label} value={r.levelCounts.GOOD} hint={`${r.settings.good} ve üstü`} />
        <Kpi label={LEVELS.WATCH.label} value={r.levelCounts.WATCH} hint={`${r.settings.watch}–${r.settings.good - 1}`} />
        <Kpi label={LEVELS.RISK.label} value={r.levelCounts.RISK} hint={`${r.settings.watch} altı`} />
        <Kpi label="Risk durumuna düşen" value={r.newlyRisk.length} hint={`son ${SCORE_RULES.trendDays} günde`} />
      </div>

      <div className="no-print card flex flex-wrap items-center gap-2 p-4">
        <span className="text-sm font-medium text-lead">Sınıf</span>
        <Link href={href({ class: "" })} className={chip(!cls)}>Tümü</Link>
        {classes.map((c) => (
          <Link key={c.id} href={href({ class: c.id })} className={chip(cls === c.id)}>{c.name}</Link>
        ))}
        <span className="ml-2 text-sm font-medium text-lead">Risk durumu</span>
        {LEVEL_FILTERS.map((f) => (
          <Link key={f.key} href={href({ level: f.key })} className={chip(lv === f.key)}>{f.label}</Link>
        ))}
        <div className="ml-auto">
          <ExportButton
            fileName={`basari_skoru${className ? "_" + className : ""}`}
            headers={["Skor", "Risk durumu", "4 hafta önce", "Değişim", "Öğrenci No", "Öğrenci", "Sınıf", ...DIM_KEYS.map((k) => SCORE_DIMS[k].label), "Açıklama", "Veli", "Veli telefonu"]}
            rows={rows.map((x) => [
              x.score,
              x.level ? LEVELS[x.level].label : "",
              x.prevScore,
              x.delta,
              x.studentNo,
              x.name,
              x.className,
              ...DIM_KEYS.map((k) => x.dims[k]),
              x.reasons.join("; "),
              x.parentName,
              x.parentPhone,
            ])}
          />
        </div>
      </div>

      <h2 className="hidden text-lg font-bold print:block">Başarı skoru{className ? ` · ${className}` : ""}</h2>

      {rows.length === 0 ? (
        <Empty>Bu filtreye uyan öğrenci yok.</Empty>
      ) : (
        <div className="card overflow-x-auto print:shadow-none print:ring-0">
          <table className="w-full text-sm">
            <thead className="bg-paper">
              <tr>
                <th className={th}>Skor</th>
                <th className={`${th} text-right`} title={`${SCORE_RULES.trendDays} gün öncesine göre`}>Değişim</th>
                <th className={`${th} pin`}>Öğrenci</th>
                <th className={th}>Sınıf</th>
                <th className={th}>Boyutlar</th>
                <th className={th}>Neden</th>
                <th className={th}>Veli</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule/70">
              {rows.map((x) => (
                <tr key={x.id} className={x.level === "RISK" ? "bg-red-50/30" : ""}>
                  <td className={td}>{x.score === null ? <span className="text-sm text-lead">Yeterli veri yok</span> : <ScoreBadge score={x.score} level={x.level} />}</td>
                  <td className={`${td} text-right`}><ScoreDelta delta={x.delta} /></td>
                  <td className={`${td} pin`}>
                    <Link href={`/kurum/ogrenciler/${x.id}`} className="font-medium hover:text-ink">{x.name}</Link>
                    <div className="num text-xs text-lead">{x.studentNo}</div>
                  </td>
                  <td className={`${td} whitespace-nowrap`}>{x.className}</td>
                  <td className={td}>
                    <div className="mb-1 text-xs text-lead">{DIM_KEYS.filter((key) => x.dims[key] !== null).length}/{DIM_KEYS.length} boyut ölçüldü</div>
                    <DimBars dims={x.dims} details={Object.fromEntries(DIM_KEYS.map((k) => [k, dimDetail(k, x.signals)]))} />
                  </td>
                  <td className={`${td} min-w-[16rem] text-[13px]`}>
                    {x.reasons.length ? x.reasons.map((t) => <div key={t}>{t}</div>) : <span className="text-lead">—</span>}
                  </td>
                  <td className={td}>
                    {x.parentName || "—"}
                    {x.parentPhone && (
                      <div className="text-xs">
                        <a className="num underline decoration-rule underline-offset-4 hover:decoration-graphite" href={`tel:${x.parentPhone.replace(/\s/g, "")}`}>{x.parentPhone}</a>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <details className="no-print card p-4">
        <summary className="cursor-pointer card-title">Skor nasıl hesaplanıyor, ayarlar</summary>
        <div className="mt-3 space-y-5">
          <ul className="list-disc space-y-0.5 pl-5 text-xs text-lead">
            <li><b>Akademik düzey:</b> son denemedeki tahmini puanın kurum içi yüzdeliği (en iyi 100, en düşük 0).</li>
            <li><b>Gelişim:</b> türü ve soru sayısı benzer son {SCORE_RULES.growthExams} denemede netin eğimi; 24 soruluk deneme 90 soruluk denemeyle kıyaslanmaz. Deneme başına −{SCORE_RULES.growthRange} net ve altı 0, +{SCORE_RULES.growthRange} net ve üstü 100, sabit gidiş 50.</li>
            <li><b>Deneme katılımı:</b> son {SCORE_RULES.participationDays} günde sınıfının girdiği denemelerden kaçına girdiği.</li>
            <li><b>Devam:</b> son {SCORE_RULES.days} günde (Geldi + Geç) / bütün yoklamalar. %{SCORE_RULES.attendanceFloor} ve altı 0, %100 devam 100.</li>
            <li><b>Ödev:</b> son {SCORE_RULES.days} günde teslimi geçen ödevlerde yapma oranı; eksik yapılan yarım sayılır.</li>
            <li>Toplam skor, boyutların ağırlıklı ortalamasıdır. Bir boyutta veri yoksa o boyut hesaba katılmaz, kalan ağırlıklar oranlanır. En az {SCORE_RULES.minDims} boyut ölçülmediyse skor ve risk durumu verilmez. Değişim sütunu aynı hesabın {SCORE_RULES.trendDays} gün önceki verilerle yapılmış hâline göredir.</li>
            <li>Skor kurum içi bir izleme aracıdır; veli karnesinde gösterilmez.</li>
          </ul>
          {manager && <ScoreSettingsForm initial={r.settings} dims={r.rows.map((x) => x.dims)} />}
        </div>
      </details>
    </div>
  );
}
