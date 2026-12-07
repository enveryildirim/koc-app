import { requireOwner } from "@/modules/identity/server";
import { PageHeader, Tabs } from "@/shared/ui/kurum";
import PrintButton from "@/shared/ui/PrintButton";
import { outliersOn } from "@/shared/stats";
import { ANALYSIS_TABS } from "./tabs";
import Combined from "./Combined";
import Progress from "./_tabs/Progress";
import Score from "./_tabs/Score";
import Teachers from "./_tabs/Teachers";
import PlanTab from "./_tabs/PlanTab";

export const dynamic = "force-dynamic";

type SP = Promise<{ tab?: string; type?: string; section?: string; class?: string; level?: string; outliers?: string; view?: string; exam?: string | string[] }>;


export default async function Page({ searchParams }: { searchParams: SP }) {
  const ownerId = await requireOwner();
  const sp = await searchParams;
  // Eski "risk" bağlantıları Başarı skoru sekmesine gider.
  const asked = sp.tab === "risk" ? "score" : sp.tab;
  const tab = asked && ANALYSIS_TABS.some((t) => t.key === asked && t.key !== "attendance") ? asked : "progress";

  return (
    <div>
      <PageHeader
        title="Analiz"
        sub="Gelişim, karne, başarı skoru, performans ve devam"
        actions={<PrintButton />}
      />
      <Tabs tabs={ANALYSIS_TABS} active={tab} />
      {tab === "progress" && <Progress ownerId={ownerId} type={sp.type} section={sp.section ?? ""} uc={outliersOn(sp.outliers)} />}
      {tab === "combined" && <Combined ownerId={ownerId} view={sp.view} type={sp.type} examIds={sp.exam} classId={sp.class ?? ""} />}
      {tab === "score" && <Score ownerId={ownerId} classId={sp.class ?? ""} level={sp.level ?? ""} />}
      {tab === "teachers" && <Teachers ownerId={ownerId} />}
      {tab === "plan" && <PlanTab ownerId={ownerId} />}
    </div>
  );
}
