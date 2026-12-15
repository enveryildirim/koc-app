import { listAcademicYears } from "@/modules/enrollment/server";
import AcademicYearLinks from "@/modules/enrollment/ui/AcademicYearLinks";
import { listPeriodExamReports } from "@/modules/exams/server";
import { requireUser } from "@/modules/identity/server";
import { examTypesOf } from "@/modules/reporting/server";
import { PageHeader, Tabs } from "@/shared/ui/kurum";
import PrintButton from "@/shared/ui/PrintButton";
import { outliersOn } from "@/shared/stats";
import { analysisTabs } from "./tabs";
import Combined from "./Combined";
import Progress from "./_tabs/Progress";
import Score from "./_tabs/Score";
import Teachers from "./_tabs/Teachers";
import PlanTab from "./_tabs/PlanTab";
import PeriodReports from "./_tabs/PeriodReports";

export const dynamic = "force-dynamic";

type SP = Promise<{ tab?: string; type?: string; section?: string; class?: string; level?: string; outliers?: string; view?: string; year?: string; exam?: string | string[]; term?: string; subject?: string; q?: string; sort?: string; compare?: string }>;


export default async function Page({ searchParams }: { searchParams: SP }) {
  const user = await requireUser();
  const ownerId = user.id;
  const [sp, years, periodExams] = await Promise.all([searchParams, listAcademicYears(ownerId), listPeriodExamReports(ownerId)]);
  const year = sp.year === "all" ? null : years.find((y) => y.id === sp.year) ?? years.find((y) => y.active);
  const yearId = year?.id ?? "all";
  const tabs = analysisTabs(periodExams.length > 0, yearId);
  const asked = sp.tab === "risk" ? "score" : sp.tab === "birlesik" ? "combined" : sp.tab;
  const explicit = tabs.find((item) => item.key === asked && item.key !== "attendance");
  const hasPeriodResults = periodExams.some((exam) => (!year || exam.academicYear === year.year) && exam.results > 0);
  const examTypes = !explicit && hasPeriodResults ? await examTypesOf(ownerId, year) : undefined;
  const tab = explicit?.key ?? (examTypes?.length === 0 ? "period" : "progress");
  const periodHref = tabs.find((item) => item.key === "period")?.href;
  const yearHref = (id: string) => {
    const params = new URLSearchParams({ tab, year: id });
    const filters = tab === "progress" ? { type: sp.type, section: sp.section, outliers: sp.outliers }
      : tab === "combined" ? { view: sp.view, type: sp.type, class: sp.class, exam: sp.exam }
      : { term: sp.term, q: sp.q, exam: sp.exam, compare: sp.compare, sort: sp.sort };
    for (const [key, value] of Object.entries(filters)) {
      for (const item of ([] as string[]).concat(value ?? [])) if (item) params.append(key, item);
    }
    return `?${params}`;
  };

  return (
    <div>
      <PageHeader
        title="Raporlar"
        sub={tabs.find((item) => item.key === tab)?.label}
        actions={tab !== "period" && <PrintButton />}
      />
      <Tabs tabs={tabs} active={tab} />
      {["progress", "combined", "period"].includes(tab) && <AcademicYearLinks years={years} selected={year?.id} href={yearHref} all />}
      {tab === "progress" && <Progress ownerId={ownerId} year={year} type={sp.type} section={sp.section ?? ""} uc={outliersOn(sp.outliers)} periodHref={periodHref} examTypes={examTypes} />}
      {tab === "combined" && <Combined ownerId={ownerId} year={year} view={sp.view} type={sp.type} examIds={sp.exam} classId={sp.class ?? ""} periodHref={periodHref} />}
      {tab === "period" && <PeriodReports ownerId={ownerId} year={year} exams={periodExams} term={sp.term}
        examId={typeof sp.exam === "string" ? sp.exam : undefined} compareId={sp.compare} subjectId={sp.subject} view={sp.view}
        search={typeof sp.q === "string" ? sp.q.slice(0, 100) : ""} sort={sp.sort} />}
      {tab === "score" && <Score ownerId={ownerId} classId={sp.class ?? ""} level={sp.level ?? ""} manager={user.manager} />}
      {tab === "teachers" && <Teachers ownerId={ownerId} />}
      {tab === "plan" && <PlanTab ownerId={ownerId} />}
    </div>
  );
}
