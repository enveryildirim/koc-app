import { classroomsOf } from "@/modules/enrollment/server";
import { institutionName, isAccountOwner, requireOwner } from "@/modules/identity/server";
import { normalizePeriod, parentShares } from "@/modules/reporting/server";
import { Empty, PageHeader } from "@/shared/ui/kurum";
import ParentPanel from "@/modules/reporting/ui/parent/ParentPanel";
import ParentReportTabs from "../_ui/ParentReportTabs";

export const dynamic = "force-dynamic";

type SP = Promise<{ class?: string; from?: string; to?: string }>;

export default async function Page({ searchParams }: { searchParams: SP }) {
  const ownerId = await requireOwner();
  const sp = await searchParams;
  const classes = await classroomsOf(ownerId);
  const institution = await institutionName(ownerId);
  const canShare = await isAccountOwner();
  const classId = sp.class ?? classes[0]?.id ?? "";
  const { from, to } = normalizePeriod(sp.from, sp.to);

  const students = await parentShares(ownerId, classId === "_external" ? { external: true } : { classroomId: classId });

  return (
    <>
      <PageHeader
        title="Veli raporları"
        sub="Seçilen dönemin deneme, ödev ve devam özetini velilere giriş gerektirmeyen bir bağlantıyla gönderin."
      />
      <ParentReportTabs active="report-card" classId={classes.find((c) => c.id === classId)?.id} />
      {classes.length === 0 ? (
        <Empty>Önce sınıf ve öğrenci ekleyin.</Empty>
      ) : (
        <ParentPanel
          institution={institution}
          classes={[...classes.map((c) => ({ id: c.id, name: c.name })), { id: "_external", name: "Kurum dışı" }]}
          classId={classId}
          from={from}
          to={to}
          students={students}
          canShare={canShare}
        />
      )}
    </>
  );
}
