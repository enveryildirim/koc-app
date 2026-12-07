import Link from "next/link";
import { notFound } from "next/navigation";
import { classroomsOf } from "@/modules/enrollment/server";
import { requireOwner } from "@/modules/identity/server";
import { EXAM_TYPES, fmtDate, sectionsKeyed, totalQuestions } from "@/modules/exams";
import { examKeyDrift, examReport, findExam } from "@/modules/exams/server";
import KeySync from "@/modules/exams/ui/KeySync";
import SolutionsToggle from "@/modules/exams/ui/SolutionsToggle";
import { publicOrigin } from "@/shared/origin";
import { Empty, PageHeader, Tabs } from "@/shared/ui/kurum";
import ExamCourse from "@/modules/exams/ui/ExamCourse";
import { listCourses } from "@/modules/schedule/server";
import PrintButton from "@/shared/ui/PrintButton";
import { withOutliers } from "@/shared/ui/Outliers";
import { outliersOn } from "@/shared/stats";
import KeyTab from "./_tabs/KeyTab";
import ScanTab from "./_tabs/ScanTab";
import TxtTab from "./_tabs/TxtTab";
import AbsentTab from "./_tabs/AbsentTab";
import PlanTab from "./_tabs/PlanTab";
import TopicsTab from "./_tabs/TopicsTab";
import ItemsTab from "./_tabs/ItemsTab";
import ClassesTab from "./_tabs/ClassesTab";
import ResultsTab from "./_tabs/ResultsTab";

export const dynamic = "force-dynamic";

type SP = Promise<{ tab?: string; class?: string; booklet?: string; outliers?: string }>;

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const ownerId = await requireOwner();
  const { id } = await params;
  const sp = await searchParams;
  const exam = await findExam(ownerId, id);
  if (!exam) notFound();
  // Havuzda cevabı sonradan değişen sorular (anahtar kurulurken kopyalanır)
  const drift = exam.secs.some((s) => s.items?.length) ? await examKeyDrift(ownerId, id) : [];
  const keyed = sectionsKeyed(exam.secs, exam.letters.length);
  const multi = exam.letters.length > 1;
  const worksheet = exam.purpose === "WORKSHEET";
  const tab = worksheet ? "key" : (sp.tab ?? (keyed ? "results" : "key"));
  const base = `/kurum/denemeler/${id}`;
  // "Uç değerleri ayır" sekmeler arasında açık kalır
  const uc = outliersOn(sp.outliers);
  const allTabs = [
    { key: "results", label: "Sıralı liste", href: `${base}?tab=results` },
    { key: "key", label: "Cevap anahtarı", href: `${base}?tab=key` },
    { key: "scan", label: "Optik form tara", href: `${base}?tab=scan` },
    { key: "txt", label: "Okuyucu dosyası (TXT)", href: `${base}?tab=txt` },
    { key: "topics", label: "Konu analizi", href: `${base}?tab=topics` },
    { key: "plan", label: "Plan uyumu", href: `${base}?tab=plan` },
    { key: "items", label: "Madde analizi", href: `${base}?tab=items` },
    { key: "classes", label: "Sınıf ortalamaları", href: `${base}?tab=classes` },
    { key: "absent", label: "Girmeyenler", href: `${base}?tab=absent` },
  ];
  // Çalışma kağıdı puanlanmaz: yalnızca cevap anahtarı (isteğe bağlı) ve kitapçık
  const tabs = (worksheet ? allTabs.filter((t) => t.key === "key") : allTabs).map((t) => ({ ...t, href: withOutliers(t.href, uc) }));
  const courses = await listCourses(ownerId);
  const fileBase = exam.name;
  const header = (
    <>
      <PageHeader
        title={exam.name}
        sub={
          worksheet
            ? `Çalışma kağıdı · ${fmtDate(exam.date)} · ${totalQuestions(exam.secs)} soru · puanlanmaz`
            : `${EXAM_TYPES[exam.type]?.label ?? exam.type} · ${fmtDate(exam.date)} · ${totalQuestions(exam.secs)} soru · ${exam.wrongPer ? `${exam.wrongPer} yanlış 1 doğruyu götürür` : "yanlış doğruyu götürmez"}`
        }
        back={{ href: "/kurum/denemeler", label: "Denemeler" }}
        actions={
          <>
            <ExamCourse examId={id} courseId={exam.courseId} courses={courses.filter((c) => c.kind !== "STUDY").map((c) => ({ id: c.id, label: `${c.classroomName} · ${c.name}` }))} />
            {exam.secs.some((s) => s.items?.length) && (
              <SolutionsToggle examId={id} open={exam.solutionsOpen} url={exam.solutionsOpen && exam.solutionToken ? `${await publicOrigin()}/cozum/${exam.solutionToken}` : null} />
            )}
            {exam.secs.some((s) => s.items?.length) && !exam.resultCount && (
              <Link href={`/kurum/denemeler/havuzdan?${new URLSearchParams({ edit: id })}`} className="btn-secondary" title="Soru ekleyin, çıkarın ya da sırasını değiştirin. Sorunun kendisi soru havuzunda düzenlenir.">
                Soruları düzenle
              </Link>
            )}
            {exam.secs.some((s) => s.items?.length) && <Link href={`${base}/kitapcik`} className={worksheet ? "btn-primary" : "btn-secondary"}>{worksheet ? "Çalışma kağıdını yazdır" : "Soru kitapçığı"}</Link>}
            {!worksheet && exam.secs.some((s) => s.items?.length) && (
              <Link href={`${base}/benzer${sp.class ? `?${new URLSearchParams({ class: sp.class })}` : ""}`} className="btn-secondary" title="Yanlış ya da boş bırakılan soruların havuzdaki benzerleri; seçtiklerinizle çalışma kağıdı hazırlanır">
                Yanlışlara benzer soru
              </Link>
            )}
            <PrintButton />
          </>
        }
      />
      {drift.length > 0 && <KeySync examId={id} drift={drift} results={exam.resultCount} multi={exam.secs.length > 1} />}
      <Tabs tabs={tabs} active={tab} />
      {!keyed && !worksheet && tab !== "key" && (
        <p className="no-print mb-4 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800 ring-1 ring-amber-200">
          Cevap anahtarı eksik. Sonuçlar anahtar girildiğinde otomatik yeniden hesaplanır. <Link className="font-semibold underline" href={`${base}?tab=key`}>Anahtarı gir</Link>
        </p>
      )}
    </>
  );

  if (tab === "key") {
    return (
      <>
        {header}
        <KeyTab ownerId={ownerId} id={id} exam={exam} />
      </>
    );
  }

  if (tab === "scan" || tab === "txt") {
    return (
      <>
        {header}
        {tab === "txt" ? <TxtTab ownerId={ownerId} id={id} exam={exam} /> : <ScanTab ownerId={ownerId} id={id} exam={exam} base={base} multi={multi} />}
      </>
    );
  }

  const report = await examReport(ownerId, id);
  if (!report) notFound();
  const classes = (await classroomsOf(ownerId)).filter((c) => report.classAvg.has(c.id));
  const classId = sp.class ?? "";
  const rows = classId ? report.rows.filter((r) => r.classId === classId) : report.rows;

  if (report.rows.length === 0) {
    return (
      <>
        {header}
        <Empty>
          Henüz sonuç yok. <Link className="font-semibold text-brand-600" href={`${base}?tab=scan`}>Optik form tarayın</Link> veya{" "}
          <Link className="font-semibold text-brand-600" href={`${base}?tab=txt`}>okuyucu dosyası yükleyin</Link>.
        </Empty>
      </>
    );
  }

  return (
    <>
      {header}
      {tab === "absent" ? (
        <AbsentTab ownerId={ownerId} id={id} base={base} fileBase={fileBase} classes={classes} classId={classId} />
      ) : tab === "plan" ? (
        <PlanTab ownerId={ownerId} id={id} base={base} classes={classes} classId={classId} />
      ) : tab === "topics" ? (
        <TopicsTab exam={exam} report={report} rows={rows} base={base} fileBase={fileBase} classes={classes} classId={classId} />
      ) : tab === "items" ? (
        <ItemsTab exam={exam} report={report} rows={rows} base={base} fileBase={fileBase} classes={classes} classId={classId} uc={uc} multi={multi} />
      ) : tab === "classes" ? (
        <ClassesTab exam={exam} report={report} base={base} fileBase={fileBase} uc={uc} />
      ) : (
        <ResultsTab id={id} exam={exam} report={report} rows={rows} base={base} fileBase={fileBase} classes={classes} classId={classId} uc={uc} />
      )}
    </>
  );
}
