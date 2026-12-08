import { activeAcademicYear } from "@/modules/enrollment/server";
import { sameSubject } from "@/modules/catalog";
import { requireOwner } from "@/modules/identity/server";
import { defaultPlanStart, schoolYearLabel, schoolYearOf } from "@/modules/planning";
import { planEditorData } from "@/modules/planning/server";
import PlanEditor from "@/modules/planning/ui/PlanEditor";
import { planTemplatesByClass } from "@/modules/curriculum/server";
import { ymd } from "@/shared/date";
import { Empty, PageHeader } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ year?: string; class?: string; subject?: string; grade?: string }> }) {
  const ownerId = await requireOwner();
  const sp = await searchParams;
  const year = Number(sp.year) >= 2000 && Number(sp.year) <= 2100 ? Number(sp.year) : (await activeAcademicYear(ownerId))?.year ?? schoolYearOf(ymd());
  const data = await planEditorData(ownerId, year);
  const suggested = defaultPlanStart(year);
  const startDate = suggested >= data.range.from && suggested <= data.range.to ? suggested : data.range.from;
  const templates = await planTemplatesByClass(ownerId, data.classrooms);
  const withSubject = data.classrooms.filter((c) => data.subjectsByClass[c.id]?.some((s) => sameSubject(s, sp.subject ?? "")));
  const templateFor = (id: string) => templates[id]?.find((t) => t.grade === sp.grade && sameSubject(t.subject, sp.subject ?? ""));
  const classroomId = sp.class && data.classrooms.some((c) => c.id === sp.class)
    ? sp.class : (withSubject.find((c) => templateFor(c.id))?.id ?? withSubject[0]?.id ?? data.classrooms[0]?.id ?? "");
  const selected = withSubject.some((c) => c.id === classroomId) ? templateFor(classroomId) : undefined;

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
          templatesByClass={templates}
          holidays={data.holidays}
          range={data.range}
          initial={{ classroomId, subject: sp.subject ?? "", startDate, source: selected?.source ?? "", curriculumLevelId: selected?.levelId }}
        />
      )}
    </div>
  );
}
