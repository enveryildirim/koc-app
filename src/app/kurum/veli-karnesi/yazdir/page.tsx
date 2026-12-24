import { requireOwner } from "@/modules/identity/server";
import { normalizePeriod, parentReports } from "@/modules/reporting/server";
import ParentReport from "@/modules/reporting/ui/parent/ParentReport";
import { experienceFor } from "../../_turler/sunucu";
import { PageHeader } from "@/shared/ui/kurum";
import PrintButton from "@/shared/ui/PrintButton";

export const dynamic = "force-dynamic";

type SP = Promise<{ class?: string; student?: string; from?: string; to?: string }>;

/** Bir sınıfın (veya tek öğrencinin) veli karnelerini yazdırma / önizleme. */
export default async function Page({ searchParams }: { searchParams: SP }) {
  const ownerId = await requireOwner();
  const sp = await searchParams;
  const { from, to } = normalizePeriod(sp.from, sp.to);
  const filter = sp.student ? { ids: [sp.student] } : sp.class === "_external" ? { external: true } : { classroomId: sp.class ?? "" };
  const { schoolRisk } = await experienceFor(ownerId);
  const reports = await parentReports(ownerId, filter, from, to, { schoolRisk });
  const back = sp.student ? `/kurum/ogrenciler/${sp.student}` : `/kurum/veli-karnesi?class=${sp.class ?? ""}&from=${from}&to=${to}`;
  return (
    <>
      <PageHeader
        title={sp.student ? "Veli karnesi önizleme" : `Veli karneleri · ${reports.length} öğrenci`}
        sub="Yazdırırken her karne ayrı sayfaya basılır."
        back={{ href: back, label: "Geri" }}
        actions={<PrintButton label="Yazdır" duplex={reports.length > 1} />}
      />
      <div className="space-y-6 print:space-y-0">
        {reports.map((r) => (
          <div key={r.student.id} data-print-unit className="print:break-after-page print:last:break-after-auto">
            <ParentReport r={r} />
          </div>
        ))}
      </div>
    </>
  );
}
