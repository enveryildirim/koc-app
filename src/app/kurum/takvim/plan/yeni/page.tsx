import { requireOwner } from "@/modules/identity/server";
import { defaultPlanStart, schoolYearLabel, schoolYearOf } from "@/modules/planning";
import { planEditorData } from "@/modules/planning/server";
import PlanEditor from "@/modules/planning/ui/PlanEditor";
import { planTemplatesByClass } from "@/modules/curriculum/server";
import { ymd } from "@/shared/date";
import { Empty, PageHeader } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ year?: string; class?: string; subject?: string }> }) {
  const ownerId = await requireOwner();
  const sp = await searchParams;
  const year = Number(sp.year) >= 2000 && Number(sp.year) <= 2100 ? Number(sp.year) : schoolYearOf(ymd());
  const data = await planEditorData(ownerId, year);
  // Müfredattan "plan oluştur" ile gelince (?subject=) o dersi olan ilk sınıf seçilir
  const subject = sp.subject;
  const withSubject = subject ? data.classrooms.find((c) => data.subjectsByClass[c.id]?.includes(subject)) : undefined;
  const classroomId = sp.class && data.classrooms.some((c) => c.id === sp.class) ? sp.class : (withSubject?.id ?? data.classrooms[0]?.id ?? "");

  return (
    <div>
      <PageHeader back={{ href: `/kurum/takvim/plan?year=${year}`, label: "Yıllık ders planı" }} title="Yeni yıllık plan" sub={`${schoolYearLabel(year)} eğitim yılı`} />
      {!data.classrooms.length ? (
        <Empty>Önce Sınıflar sayfasından sınıf ekleyin.</Empty>
      ) : (
        <PlanEditor
          year={year}
          classrooms={data.classrooms}
          subjectsByClass={data.subjectsByClass}
          templatesByClass={await planTemplatesByClass(ownerId, data.classrooms)}
          holidays={data.holidays}
          initial={{ classroomId, subject: sp.subject ?? "", startDate: defaultPlanStart(year), source: "" }}
        />
      )}
    </div>
  );
}
