import Link from "next/link";
import { choicesFor, discriminationLabel, ITEM_FLAGS, ITEM_RULES, itemAnalysis, LETTERS } from "@/modules/exams";
import { Kpi, th, td } from "@/shared/ui/kurum";
import ExportButton from "@/shared/ui/ExportButton";
import { OutlierToggle, withOutliers } from "@/shared/ui/Outliers";
import ClassFilter from "./ClassFilter";
import type { ClassOption, Exam, Report, ReportRow } from "./types";

/* ------------------------------ Madde analizi ------------------------------ */
export default function ItemsTab({ exam, report, rows, base, fileBase, classes, classId, uc, multi }: { exam: Exam; report: Report; rows: ReportRow[]; base: string; fileBase: string; classes: ClassOption[]; classId: string; uc: boolean; multi: boolean }) {
  const c = choicesFor(exam.type);
  const letters = LETTERS.slice(0, c).split("");
  // Uç değerler (düğme açıkken) madde analizine katılmaz: yanlış kitapçıklı bir kâğıt bütün soruların
  // güçlüğünü düşürür ve ayırt ediciliği bozar. Grup: seçili sınıf ya da kurum.
  const scopeA = classId ? report.classAvg.get(classId) : report.general;
  const outIds = new Set(uc && scopeA ? [...scopeA.low, ...scopeA.high].map((o) => o.id) : []);
  const { items, skipped } = itemAnalysis(exam.secs, rows.filter((r) => !outIds.has(r.id)), c);
  const hasTopics = items.some((x) => x.topic);
  const hasLevels = items.some((x) => x.level);
  const flagged = items.filter((x) => x.flag);
  const fmtD = (d: number | null) => (d === null ? "—" : d.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const avgP = items.length ? Math.round(items.reduce((a, x) => a + x.p, 0) / items.length) : 0;
  const n = items[0]?.n ?? 0;
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4">
        <Kpi label="Ortalama güçlük" value={`%${avgP}`} hint={`${n} öğrencinin doğru oranı`} />
        <Kpi label="Gözden geçirilecek soru" value={flagged.length} hint="anahtar şüphesi veya düşük ayırt edicilik" />
        <Kpi label="Çok zor" value={items.filter((x) => x.p < ITEM_RULES.hard).length} hint={`doğru oranı %${ITEM_RULES.hard} altı`} />
        <Kpi label="Çok kolay" value={items.filter((x) => x.p > ITEM_RULES.easy).length} hint={`doğru oranı %${ITEM_RULES.easy} üstü`} />
      </div>
      <div className="no-print mb-3 flex flex-wrap items-center gap-2">
        <ClassFilter base={base} tab="items" classes={classes} classId={classId} extra={uc ? "&outliers=1" : ""} />
        <OutlierToggle on={uc} href={withOutliers(`${base}?tab=items${classId ? `&class=${classId}` : ""}`, !uc)} />
        {uc && (
          <span className="text-[13px] text-lead">
            {!scopeA?.fences ? "Grup küçük, ayrılmadı." : outIds.size ? `${outIds.size} uç değer analize katılmadı: ${[...scopeA.low, ...scopeA.high].map((o) => o.name).join(", ")}.` : "Uç değer yok."}
          </span>
        )}
        <ExportButton
          fileName={`${fileBase} - madde analizi${outIds.size ? " (uç değerler ayrıldı)" : ""}`}
          headers={["Ders", "Soru (A)", ...(hasTopics ? ["Konu"] : []), ...(hasLevels ? ["Bilişsel düzey"] : []), "Cevap", ...letters.map((l) => `${l} %`), "Boş %", "Güçlük (doğru %)", "Ayırt edicilik", "Uyarı"]}
          rows={items.map((x) => [
            x.section,
            x.q,
            ...(hasTopics ? [x.topic] : []),
            ...(hasLevels ? [x.level] : []),
            x.key,
            ...letters.map((l) => x.choices[l]),
            x.blank,
            x.p,
            x.d,
            x.flag ? ITEM_FLAGS[x.flag] : "",
          ])}
        />
      </div>
      {skipped.length > 0 && (
        <p className="mb-3 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800 ring-1 ring-amber-200">
          Kitapçık eşlemesi olmadığı için analize katılmayanlar:{" "}
          {skipped.map((x) => `${x.section}, ${x.booklet} kitapçığı (${x.count} öğrenci)`).join("; ")}.{" "}
          <Link className="font-semibold underline" href={`${base}?tab=key`}>Cevap anahtarında eşlemeyi girin</Link>.
        </p>
      )}
      <p className="mb-4 text-sm text-lead">
        {multi ? "Bütün kitapçıklar A sırasına çevrilerek birleştirildi; soru numaraları A kitapçığına göredir. " : ""}
        Ayırt edicilik, bölümde en başarılı %27 ile en başarısız %27 öğrencinin doğru oranı farkıdır: 0,40 ve üstü çok iyi, 0,30 iyi, 0,20 düzeltilebilir, altı zayıf.
        {n > 0 && n < ITEM_RULES.minN ? ` Katılım ${ITEM_RULES.minN} öğrencinin altında; ayırt edicilik değerleri yalnızca fikir verir.` : ""}
      </p>
      {exam.secs.map((sec) => {
        const list = items.filter((x) => x.section === sec.name);
        return (
          <div key={sec.name} className="card mb-4 overflow-x-auto">
            <h3 className="border-b border-rule/70 px-4 py-2 font-semibold">
              {sec.name}
              {list.some((x) => x.flag) && <span className="ml-2 text-xs font-normal text-red-700">{list.filter((x) => x.flag).length} soru gözden geçirilmeli</span>}
            </h3>
            <table className="w-full text-sm">
              <thead className="bg-paper">
                <tr>
                  <th className={`${th} pin`}>Soru</th>
                  {hasTopics && <th className={th}>Konu</th>}
                  {hasLevels && <th className={th}>Bilişsel</th>}
                  <th className={th}>Cevap</th>
                  {letters.map((l) => (
                    <th key={l} className={`${th} text-right`}>{l}</th>
                  ))}
                  <th className={`${th} text-right`}>Boş</th>
                  <th className={th}>Güçlük</th>
                  <th className={`${th} text-right`}>Ayırt edicilik</th>
                  <th className={th}>Uyarı</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/70">
                {list.map((x) => {
                  const dl = x.d === null ? null : discriminationLabel(x.d);
                  return (
                    <tr key={x.q} className={x.flag === "KEY" ? "bg-red-50/40" : ""}>
                      <td className={`${td} pin font-semibold`}>{x.q}</td>
                      {hasTopics && <td className={`${td} max-w-[14rem] truncate text-lead`} title={x.topic}>{x.topic || "—"}</td>}
                      {hasLevels && <td className={`${td} text-lead`}>{x.level || "—"}</td>}
                      <td className={`${td} font-bold text-emerald-700`}>{x.key || "?"}</td>
                      {letters.map((l) => (
                        <td
                          key={l}
                          className={`${td} text-right tabular-nums ${
                            l === x.key ? "font-bold text-emerald-700" : l === x.topDistractor?.letter && x.choices[l] >= 20 ? "font-semibold text-amber-700" : "text-lead"
                          }`}
                        >
                          %{x.choices[l]}
                        </td>
                      ))}
                      <td className={`${td} text-right tabular-nums text-lead`}>%{x.blank}</td>
                      <td className={`${td} w-36`}>
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded bg-mist">
                            <div className={x.p < 40 ? "h-full bg-red-400" : "h-full bg-emerald-500"} style={{ width: `${x.p}%` }} />
                          </div>
                          <span className={`w-9 text-right text-xs font-semibold ${x.p < 40 ? "text-red-600" : ""}`}>%{x.p}</span>
                        </div>
                      </td>
                      <td className={`${td} text-right tabular-nums`}>
                        <b>{fmtD(x.d)}</b>
                        {dl && <div className={`text-[11px] ${dl.cls}`}>{dl.label}</div>}
                      </td>
                      <td className={`${td} text-[13px]`}>
                        {x.flag === "KEY" && x.topDistractor ? (
                          <span className="text-red-700">
                            {ITEM_FLAGS.KEY}: başarılı grubun %{x.topDistractor.upperPct} kadarı {x.topDistractor.letter} şıkkını seçti
                          </span>
                        ) : x.flag ? (
                          <span className={x.flag === "NEGATIVE_D" ? "text-red-700" : "text-amber-700"}>{ITEM_FLAGS[x.flag]}</span>
                        ) : (
                          <span className="text-lead">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })}
    </>
  );
}
