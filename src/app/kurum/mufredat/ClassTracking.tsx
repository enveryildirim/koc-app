import Link from "next/link";
import { sameSubject } from "@/modules/catalog";
import { gradeLabel, gradeScope, planSourceOf, type CurriculumRow } from "@/modules/curriculum";
import { activeAcademicYear, classroomsOf } from "@/modules/enrollment/server";
import { defaultPlanStart, mondayOf, schoolYearOf } from "@/modules/planning";
import { planningYearRange } from "@/modules/planning/server";
import PlanFromCurriculum from "@/modules/planning/ui/PlanFromCurriculum";
import { curriculumTracking, type TopicTracking } from "@/modules/reporting/server";
import { listCourses } from "@/modules/schedule/server";
import { ymd } from "@/shared/date";
import { td, th } from "@/shared/ui/kurum";
import TopicTable, { type TopicColumn } from "./TopicTable";

function Progress({ percent, color = "bg-emerald-500" }: { percent: number; color?: string }) {
  return (
    <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded bg-mist">
      <div className={`h-full ${color}`} style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} />
    </div>
  );
}

const action = "text-brand-700 underline-offset-2 hover:underline";

export default async function ClassTracking({ ownerId, subject, grade, setRows }: {
  ownerId: string;
  subject: string;
  grade: string;
  setRows: (CurriculumRow & { levelId: string | null })[];
}) {
  const scope = gradeScope(grade);
  const [tracking, classrooms, courses] = await Promise.all([
    curriculumTracking(ownerId, subject, grade),
    classroomsOf(ownerId),
    listCourses(ownerId),
  ]);
  const subjectCourses = courses.filter((course) => sameSubject(course.name, subject));
  const classCourses = new Map<string, string>();
  for (const course of subjectCourses) {
    if (!classCourses.has(course.classroomId)) classCourses.set(course.classroomId, course.name);
  }
  const users = classrooms.filter((classroom) => scope.levels.includes(classroom.level) && classCourses.has(classroom.id));
  const plannedClasses = new Set(tracking.classPlans.map((plan) => plan.classroomId));
  const noPlan = users.filter(({ id }) => !plannedClasses.has(id));
  const creatable = noPlan.filter(({ id }) => !tracking.otherPlans.some((plan) => plan.classroomId === id))
    .map(({ id, name }) => ({ id, name, subject: classCourses.get(id) ?? subject }));
  const editorHref = (classId?: string) => `/kurum/takvim/plan/yeni?${new URLSearchParams({
    subject: classId ? classCourses.get(classId) ?? subject : subject,
    grade,
    ...(classId ? { class: classId } : {}),
  })}`;

  let planAction: React.ReactNode = !users.length && (
    <Link href={editorHref()} className={action}>Yıllık plan oluştur</Link>
  );
  if (creatable.length && setRows.length) {
    const today = ymd();
    const year = (await activeAcademicYear(ownerId))?.year ?? schoolYearOf(today);
    planAction = (
      <PlanFromCurriculum
        key={JSON.stringify([subject, grade])}
        setName={`${subject} · ${gradeLabel(grade)}`}
        topics={setRows.length}
        source={planSourceOf(setRows)}
        levelId={setRows.find((row) => row.levelId)?.levelId ?? null}
        classes={creatable}
        year={year}
        range={await planningYearRange(ownerId, year)}
        defaultStart={defaultPlanStart(year)}
        thisWeek={mondayOf(today)}
        editorHref={editorHref(creatable[0].id)}
      />
    );
  }

  const { rows, classPlans, unmatched, examCount } = tracking;
  const doneTopics = rows.filter(({ plan }) => plan.planned > 0 && plan.done === plan.planned).length;
  const lateTopics = rows.filter(({ plan }) => plan.late > 0).length;
  const assessed = rows.filter(({ assess }) => assess.count > 0).length;
  const noBank = rows.filter(({ bank }) => !bank).length;
  const hasExams = scope.examTypes.length > 0;
  const measured = rows.filter(({ exam }) => exam.rate !== null).length;
  const weak = rows.filter(({ exam }) => exam.rate !== null && exam.rate < 50).length;
  const unmatchedGroups = [
    ["Yıllık planlarda", unmatched.plan],
    ["Soru havuzunda", unmatched.bank],
    ["Denemelerde", unmatched.exam],
  ] as const;

  const columns: TopicColumn<TopicTracking>[] = [
    {
      label: "Yıllık plan",
      headingClass: "sm:w-32",
      render: ({ plan }) => plan.planned ? (
        <>
          <div className="flex items-center gap-2">
            <Progress percent={(plan.done / plan.planned) * 100} />
            <span className="num shrink-0 text-xs text-lead">{plan.done}/{plan.planned}</span>
          </div>
          {plan.late > 0 && <div className="text-xs text-red-700">{plan.late} sınıfta gecikti</div>}
        </>
      ) : <span className="text-xs text-lead">Planda yok</span>,
    },
    {
      label: "Değerlendirme",
      cellClass: "text-xs",
      render: ({ assess }) => assess.count ? (
        <span>
          {assess.count} kez{assess.avg !== null && <span className={`ml-1 font-semibold ${assess.avg < 50 ? "text-red-700" : ""}`}>%{assess.avg}</span>}
        </span>
      ) : <span className="text-lead">—</span>,
    },
  ];
  if (noBank < rows.length) {
    columns.push({
      label: "Havuz",
      headingClass: "text-right",
      cellClass: "num text-right",
      render: ({ topic, bank }) => bank ? (
        <Link href={`/kurum/soru-havuzu?${new URLSearchParams({ subject, topic })}`} className="underline decoration-rule underline-offset-2 hover:decoration-graphite">{bank}</Link>
      ) : <span className="text-amber-700">0</span>,
    });
  }
  if (hasExams) {
    columns.push({
      label: "Deneme başarısı",
      headingClass: "sm:w-36",
      render: ({ exam }) => exam.rate === null ? <span className="text-xs text-lead">Ölçülmedi</span> : (
        <div className="flex items-center gap-2" title={`${exam.questions} soru, ${exam.total} cevap`}>
          <Progress percent={exam.rate} color={exam.rate < 50 ? "bg-red-400" : exam.rate < 70 ? "bg-amber-400" : "bg-emerald-500"} />
          <span className={`num shrink-0 text-right text-xs font-semibold ${exam.rate < 50 ? "text-red-700" : ""}`}>%{exam.rate}</span>
        </div>
      ),
    });
  }

  return (
    <section aria-label="Sınıf takibi" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 text-sm">
        {classPlans.length > 0 ? (
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-lead">
            <span><strong className="num text-graphite">{doneTopics}/{rows.length}</strong> konu işlendi</span>
            <span className={lateTopics ? "text-red-700" : ""}><strong className="num">{lateTopics}</strong> geciken konu</span>
          </p>
        ) : (
          <p className="text-lead">
            {users.length ? "Bu müfredata bağlı yıllık plan yok." : subjectCourses.length
              ? `${gradeLabel(grade)} düzeyinde bu dersi alan sınıf yok.`
              : "Kurumdaki hiçbir sınıfta bu ders açılmamış."}
          </p>
        )}
        {planAction}
      </div>

      {(classPlans.length > 0 || noPlan.length > 0) && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-rule">
              <tr>
                <th scope="col" className={th}>Sınıf</th>
                <th scope="col" className={`${th} sm:w-40`}>İşlenen</th>
                <th scope="col" className={th}>Durum</th>
                <th scope="col"><span className="sr-only">İşlem</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule/70">
              {classPlans.map((plan) => (
                <tr key={plan.planId}>
                  <th scope="row" className={`${td} text-left font-medium`}>
                    <Link href={`/kurum/siniflar/${plan.classroomId}`} className="hover:underline">{plan.classroom}</Link>
                  </th>
                  <td className={td}>
                    <div className="flex items-center gap-2">
                      <Progress percent={plan.linked ? (plan.done / plan.linked) * 100 : 0} />
                      <span className="num shrink-0 text-xs text-lead">{plan.done}/{plan.linked}</span>
                    </div>
                  </td>
                  <td className={td}>
                    {plan.late ? <span className="text-xs font-semibold text-red-700">{plan.late} konu gecikti</span> : <span className="text-xs font-semibold text-emerald-700">Plana uygun</span>}
                    {plan.linked < plan.total && <div className="text-xs text-amber-700">{plan.total - plan.linked} plan konusu müfredatta yok</div>}
                  </td>
                  <td className={`${td} text-right`}>
                    <Link href={`/kurum/takvim/plan/${plan.planId}`} className={action}>Planı aç</Link>
                  </td>
                </tr>
              ))}
              {noPlan.map((classroom) => {
                const other = tracking.otherPlans.find((plan) => plan.classroomId === classroom.id);
                return (
                  <tr key={classroom.id}>
                    <th scope="row" className={`${td} text-left font-medium`}>
                      <Link href={`/kurum/siniflar/${classroom.id}`} className="hover:underline">{classroom.name}</Link>
                    </th>
                    <td className={`${td} text-lead`} colSpan={2}>{other ? "Plan başka bir müfredata bağlı." : "Yıllık plan yok."}</td>
                    <td className={`${td} text-right`}>
                      <Link href={other ? `/kurum/takvim/plan/${other.id}?edit=1` : editorHref(classroom.id)} className={action}>
                        {other ? "Planı düzenle" : "Plan oluştur"}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <details className="border-t border-rule pt-2">
        <summary className="cursor-pointer rounded-md py-2 text-sm font-semibold">Konu bazında takip</summary>
        <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-lead">
          <li><strong className="num">{assessed}/{rows.length}</strong> konu değerlendirildi</li>
          <li><strong className="num">{noBank}</strong> konunun havuzda sorusu yok</li>
          {hasExams && <li><strong className="num">{measured}/{rows.length}</strong> konu denemede ölçüldü{examCount > 0 && ` · ${examCount} deneme · ${weak} konu %50'nin altında`}</li>}
        </ul>
        <TopicTable rows={rows} columns={columns} />
        {unmatchedGroups.some(([, list]) => list.length) && (
          <div className="mt-3 text-sm">
            <h3 className="card-title">Müfredatta karşılığı bulunmayan konular</h3>
            <dl className="mt-2 grid gap-2 sm:grid-cols-3">
              {unmatchedGroups.map(([label, list]) => list.length > 0 && (
                <div key={label}>
                  <dt className="text-xs font-semibold text-lead">{label}</dt>
                  <dd className="mt-0.5 text-[13px]">{list.slice(0, 12).map(({ name, n }) => `${name}${n > 1 ? ` (${n})` : ""}`).join(", ")}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </details>
    </section>
  );
}
