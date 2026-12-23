import { notFound } from "next/navigation";
import { requireOwner } from "@/modules/identity/server";
import { mondayOf, schoolYearLabel } from "@/modules/planning";
import { findPlan, planEditorData } from "@/modules/planning/server";
import PlanActions from "@/modules/planning/ui/PlanActions";
import PlanCatchUp from "@/modules/planning/ui/PlanCatchUp";
import ExtraTopics from "@/modules/planning/ui/ExtraTopics";
import PlanEditor from "@/modules/planning/ui/PlanEditor";
import { planTemplatesByClass } from "@/modules/curriculum/server";
import { planTopicTracking } from "@/modules/reporting/server";
import TopicTracking from "@/modules/reporting/ui/TopicTracking";
import { ymd } from "@/shared/date";
import { Kpi, PageHeader } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> }) {
  const ownerId = await requireOwner();
  const { id } = await params;
  const { edit } = await searchParams;
  const plan = await findPlan(ownerId, id);
  if (!plan) notFound();
  const today = ymd();
  const title = `${plan.subject} · ${plan.classroom.name}`;
  const back = { href: `/kurum/takvim/plan?year=${plan.year}`, label: "Yıllık ders planı" };

  if (edit) {
    const data = await planEditorData(ownerId, plan.year);
    const classrooms = data.classrooms.some((c) => c.id === plan.classroomId) ? data.classrooms : [...data.classrooms, plan.classroom];
    return (
      <div>
        <PageHeader back={{ href: `/kurum/takvim/plan/${plan.id}`, label: title }} title="Planı düzenle" sub={`${schoolYearLabel(plan.year)} eğitim yılı`} />
        <PlanEditor
          planId={plan.id}
          year={plan.year}
          classrooms={classrooms}
          subjectsByClass={data.subjectsByClass}
          templatesByClass={await planTemplatesByClass(ownerId, classrooms)}
          holidays={data.holidays}
          range={data.range}
          curriculumLevelName={plan.curriculumLevel?.name}
          initial={{ classroomId: plan.classroomId, subject: plan.subject, startDate: plan.startDate, source: plan.source, curriculumLevelId: plan.curriculumLevelId }}
        />
      </div>
    );
  }

  const t = await planTopicTracking(ownerId, plan.id, today);
  // Plan yukarıda bulundu; arada silinmişse sayfa yine "bulunamadı" olur.
  if (!t) notFound();
  const p = t.progress;
  const others = (await planEditorData(ownerId, plan.year)).classrooms.filter((c) => c.id !== plan.classroomId);
  const total = t.rows.length;
  return (
    <div>
      <PageHeader
        back={back}
        title={title}
        sub={`${schoolYearLabel(plan.year)} · konu takibi${plan.curriculumLevel ? ` · ${plan.curriculumLevel.name} müfredatı` : ""}`}
        actions={<PlanActions planId={plan.id} classrooms={others} />}
      />
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Kpi label="İşlenen" value={`${p.done}/${p.total}`} hint={`%${p.rate} · bugüne kadar ${p.due} konu planlıydı`} />
        <Kpi label="Geciken konu" value={p.late} hint={p.late ? `planlanan haftası geçti, işlenmedi${t.extras.length ? ` · ${t.extras.length} plan dışı konu işlendi` : ""}` : "gecikme yok"} />
        <Kpi label="Durum" value={p.behindWeeks > 0 ? `${p.behindWeeks} hafta geride` : "Plana uygun"} />
        <Kpi
          label="Müfredata bağlı"
          value={`${t.linked}/${total}`}
          hint={t.linked === total ? "hepsi müfredat takibinde" : `${total - t.linked} konu müfredatta yok`}
        />
      </div>
      <PlanCatchUp planId={plan.id} show={p.done === 0 && p.late > 0} startDate={plan.startDate} due={p.due} thisWeek={mondayOf(today)} />
      <p className="mb-3 text-[13px] text-lead">
        Konular yoklama alınırken işaretlenir; buradan da işaretleyebilirsiniz. Sözlü / yazılı değerlendirme bir konuya bağlanınca
        &quot;Değerlendirme&quot; sütununda, konusu girilmiş denemeler &quot;Deneme&quot; sütununda görünür.
      </p>
      <TopicTracking rows={t.rows} holidays={t.holidays} today={today} startDate={plan.startDate} unmarked={p.done === 0} />
      <ExtraTopics items={t.extras} />
    </div>
  );
}
