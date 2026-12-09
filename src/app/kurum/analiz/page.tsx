import { listAcademicYears } from "@/modules/enrollment/server";
import AcademicYearLinks from "@/modules/enrollment/ui/AcademicYearLinks";
import { requireUser } from "@/modules/identity/server";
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

type SP = Promise<{ tab?: string; type?: string; section?: string; class?: string; level?: string; outliers?: string; view?: string; year?: string; exam?: string | string[] }>;


export default async function Page({ searchParams }: { searchParams: SP }) {
  const user = await requireUser();
  const ownerId = user.id;
  const [sp, years] = await Promise.all([searchParams, listAcademicYears(ownerId)]);
  const year = sp.year === "all" ? null : years.find((y) => y.id === sp.year) ?? years.find((y) => y.active);
  const yearId = year?.id ?? "all";
  // Eski "risk" bağlantıları Başarı skoru sekmesine gider.
  const asked = sp.tab === "risk" ? "score" : sp.tab;
  const tab = asked && ANALYSIS_TABS.some((t) => t.key === asked && t.key !== "attendance") ? asked : "progress";

  return (
    <div>
      <PageHeader
        title="Raporlar"
        sub="Gelişim, karne, başarı skoru, performans ve devam"
        actions={<PrintButton />}
      />
      <Tabs tabs={ANALYSIS_TABS.map((item) => ({ ...item, href: `${item.href}${item.href.includes("?") ? "&" : "?"}year=${yearId}` }))} active={tab} />
      {(tab === "progress" || tab === "combined") && <AcademicYearLinks years={years} selected={year?.id} href={(id) => `?tab=${tab}&year=${id}`} all />}
      {tab === "progress" && <Progress ownerId={ownerId} year={year} type={sp.type} section={sp.section ?? ""} uc={outliersOn(sp.outliers)} />}
      {tab === "combined" && <Combined ownerId={ownerId} year={year} view={sp.view} type={sp.type} examIds={sp.exam} classId={sp.class ?? ""} />}
      {tab === "score" && <Score ownerId={ownerId} classId={sp.class ?? ""} level={sp.level ?? ""} manager={user.manager} />}
      {tab === "teachers" && <Teachers ownerId={ownerId} />}
      {tab === "plan" && <PlanTab ownerId={ownerId} />}
    </div>
  );
}
