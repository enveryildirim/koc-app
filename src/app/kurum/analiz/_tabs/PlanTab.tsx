import Link from "next/link";
import { behindTone, schoolYearLabel } from "@/modules/planning";
import { planAlerts } from "@/modules/planning/server";
import { fmtDay, ymd } from "@/shared/date";
import { Empty, Kpi, td, th } from "@/shared/ui/kurum";

/* ================================ 4. Yıllık plan ================================ */

const fmtShort = (d: string) => fmtDay(d, { day: "numeric", month: "short" });

export default async function PlanTab({ ownerId }: { ownerId: string }) {
  const a = await planAlerts(ownerId, ymd());
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-2">
        <Kpi label="Planlı ders" value={`${a.plannedCount} / ${a.pairCount}`} hint={`${schoolYearLabel(a.year)} · ders programındaki sınıf-ders çiftleri`} />
        <Kpi label="Plana göre geride" value={a.behind.length} hint="bitiş haftası geçmiş, işlenmemiş konusu olan" />
        <Kpi label="Gecikme yüzünden işlenmeden sorulan" value={a.late.length} hint="son 45 gündeki denemelerde (konu × sınıf)" />
      </div>
      {a.plannedCount === 0 ? (
        <Empty>
          Henüz yıllık ders planı yok. <Link href="/kurum/takvim/plan" className="font-semibold text-brand-600">Yıllık ders planı</Link> sayfasından oluşturabilirsiniz.
        </Empty>
      ) : (
        <>
          <section>
            <h2 className="mb-2 text-lg font-semibold">Plana göre geride kalan dersler</h2>
            {a.behind.length === 0 ? (
              <Empty>Tüm planlar yolunda.</Empty>
            ) : (
              <div className="card overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-paper">
                    <tr>
                      <th className={`${th} pin`}>Sınıf</th>
                      <th className={th}>Ders</th>
                      <th className={th}>Öğretmen</th>
                      <th className={`${th} text-right`}>Geride</th>
                      <th className={`${th} text-right`}>Geciken konu</th>
                      <th className={`${th} text-right`}>İşlenen</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule/70">
                    {a.behind.map((r) => (
                      <tr key={r.plan!.id}>
                        <td className={`${td} pin font-medium`}>{r.classroom}</td>
                        <td className={td}>{r.subject}</td>
                        <td className={`${td} text-lead`}>{r.teachers.join(", ") || "—"}</td>
                        <td className={`${td} text-right font-semibold ${behindTone(r.plan!.progress.behindWeeks).text}`}>{r.plan!.progress.behindWeeks} hafta</td>
                        <td className={`${td} text-right`}>{r.plan!.progress.late}</td>
                        <td className={`${td} text-right text-lead`}>{r.plan!.progress.done} / {r.plan!.progress.total}</td>
                        <td className={`${td} text-right`}>
                          <Link href={`/kurum/takvim/plan/${r.plan!.id}`} className="text-brand-700 hover:underline">Plan</Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <section>
            <h2 className="mb-1 text-lg font-semibold">Gecikme yüzünden denemede işlenmeden sorulan konular</h2>
            <p className="mb-2 text-sm text-lead">
              Plana göre deneme tarihinden önce işlenmiş olması gereken ama işlenmemiş konular. Planda daha sonraya bırakılan konular burada listelenmez; onları
              denemenin &quot;Plan uyumu&quot; sekmesinde görebilirsiniz.
            </p>
            {a.late.length === 0 ? (
              <Empty>Son 45 günde böyle bir konu yok.</Empty>
            ) : (
              <div className="card overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-paper">
                    <tr>
                      <th className={th}>Deneme</th>
                      <th className={th}>Sınıf</th>
                      <th className={th}>Ders</th>
                      <th className={th}>Konu</th>
                      <th className={th}>Planlanan hafta</th>
                      <th className={`${th} text-right`}>Doğru oranı</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule/70">
                    {a.late.map((e) => (
                      <tr key={`${e.examId}|${e.classroomId}|${e.section}|${e.topic}`}>
                        <td className={td}>
                          <Link href={`/kurum/denemeler/${e.examId}?tab=plan&class=${e.classroomId}`} className="hover:text-brand-700">{e.exam}</Link>
                          <div className="text-xs text-lead">{fmtShort(e.date)}</div>
                        </td>
                        <td className={`${td} font-medium`}>{e.classroom}</td>
                        <td className={td}>{e.section}</td>
                        <td className={td}>{e.topic}</td>
                        <td className={`${td} text-lead`}>{e.plannedWeek ? `${fmtShort(e.plannedWeek)} haftası` : "—"}</td>
                        <td className={`${td} text-right ${e.rate < 50 ? "font-semibold text-red-600" : ""}`}>%{e.rate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
