import { requireAdmin } from "@/modules/identity/server";
import { OMR_ARCHIVE_DAYS, omrArchiveSummary } from "@/shared/omr-archive";
import { Empty, PageHeader, td, th } from "@/shared/ui/kurum";
import AdminTabs from "../AdminTabs";

export const dynamic = "force-dynamic";

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} MB`;

export default async function OmrArchivePage() {
  await requireAdmin();
  const days = await omrArchiveSummary();
  const total = days.reduce((t, d) => ({ scans: t.scans + d.scans, labeled: t.labeled + d.labeled, bytes: t.bytes + d.bytes }), { scans: 0, labeled: 0, bytes: 0 });
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <AdminTabs active="omr" />
      <PageHeader
        title="Optik arşivi"
        sub={`Okutulan optik formların görüntüleri ve okuma sonuçları ${OMR_ARCHIVE_DAYS} gün saklanır; okuyucuyu iyileştirmek için indirilir. Görüntülerde öğrenci adı ve numarası bulunabilir.`}
      />
      {!days.length ? <Empty>Henüz okutulan form yok.</Empty> : (
        <div className="space-y-4">
          <form method="get" action="/api/admin/omr-archive" className="card flex flex-wrap items-end gap-3 px-4 py-3">
            <p className="w-full text-sm text-lead">
              <span className="num font-semibold text-graphite">{total.scans}</span> okuma, <span className="num">{total.labeled}</span> tanesi kaydedilmiş sonuçla etiketli · <span className="num">{mb(total.bytes)}</span>
            </p>
            <label className="text-sm">
              <span className="mb-1 block text-lead">Şu günden itibaren (boşsa tümü)</span>
              <input type="date" name="from" className="input" min={days[days.length - 1].day} max={days[0].day} />
            </label>
            <button type="submit" className="btn-primary min-h-11">Zip olarak indir</button>
          </form>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-rule">
                  <th className={th}>Gün</th>
                  <th className={`${th} text-right`}>Okuma</th>
                  <th className={`${th} text-right`}>Etiketli</th>
                  <th className={`${th} text-right`}>Okunamayan</th>
                  <th className={`${th} text-right`}>Boyut</th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d.day} className="border-b border-rule/60">
                    <td className={`${td} num`}>{d.day}</td>
                    <td className={`${td} num text-right`}>{d.scans}</td>
                    <td className={`${td} num text-right`}>{d.labeled}</td>
                    <td className={`${td} num text-right`}>{d.failed}</td>
                    <td className={`${td} num text-right whitespace-nowrap`}>{mb(d.bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
