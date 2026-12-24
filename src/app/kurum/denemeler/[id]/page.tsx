import Link from "next/link";
import { notFound } from "next/navigation";
import { classroomsOf } from "@/modules/enrollment/server";
import { hasCapability, requireUser } from "@/modules/identity/server";
import { defaultExamTab, EXAM_TYPES, fmtDate, fmtNet, sectionsKeyed, totalQuestions } from "@/modules/exams";
import { currentExamSolutionToken, examKeyDrift, examReport, findExam, findPeriodExam } from "@/modules/exams/server";
import KeySync from "@/modules/exams/ui/KeySync";
import SolutionsToggle from "@/modules/exams/ui/SolutionsToggle";
import { publicOrigin } from "@/shared/origin";
import { Empty, PageHeader, Tabs } from "@/shared/ui/kurum";
import ExamCourse from "@/modules/exams/ui/ExamCourse";
import { listCourses } from "@/modules/schedule/server";
import { LinkPending } from "@/shared/ui/LinkPending";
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
import AnswerSimilarityTab from "./_tabs/AnswerSimilarityTab";
import PeriodExamDetail from "@/modules/exams/ui/PeriodExamDetail";
import DeleteResult from "@/modules/exams/ui/DeleteResult";

export const dynamic = "force-dynamic";

type SP = Promise<{ tab?: string; class?: string; booklet?: string; outliers?: string; page?: string; student?: string; subject?: string; status?: string; sort?: string; view?: string }>;

const EXAM_SECTIONS = [
  { key: "preparation", label: "Hazırlık", tabs: [{ key: "key", label: "Cevap anahtarı" }] },
  { key: "entry", label: "Sonuç gir", tabs: [
    { key: "scan", label: "Optik form tara" },
    { key: "txt", label: "Okuyucu dosyası yükle" },
  ] },
  { key: "results", label: "Sonuçlar", tabs: [
    { key: "results", label: "Sıralı sonuç listesi" },
    { key: "absent", label: "Sonucu olmayanlar" },
  ] },
  { key: "analysis", label: "Analiz", tabs: [
    { key: "topics", label: "Konu analizi" },
    { key: "items", label: "Soru analizi" },
    { key: "similarity", label: "Cevap benzerliği" },
    { key: "classes", label: "Sınıf ortalamaları" },
    { key: "plan", label: "Plan uyumu" },
  ] },
];

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id: ownerId, manager } = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const exam = await findExam(ownerId, id);
  if (!exam) {
    const personal = await findPeriodExam(ownerId, id);
    if (!personal) notFound();
    const canCopy = await hasCapability(ownerId, "periodCourses");
    return <PeriodExamDetail exam={personal} studentId={sp.student} manager={manager} canCopy={canCopy} scan={sp.tab === "scan"}
      analysis={sp.tab === "analysis"} subjectId={sp.subject} status={sp.status} sort={sp.sort} view={sp.view} />;
  }
  const worksheet = exam.purpose === "WORKSHEET";
  // Etüt mesulü de görür: sonuçları zaten görüyor, benzerlik aynı sonuçlardan hesaplanır
  const canViewSimilarity = !worksheet && !exam.targetStudentId;
  if (sp.tab === "similarity" && !canViewSimilarity) notFound();
  // Havuzda cevabı sonradan değişen sorular (anahtar kurulurken kopyalanır)
  const drift = exam.secs.some((s) => s.items?.length) ? await examKeyDrift(ownerId, id) : [];
  const keyed = sectionsKeyed(exam.secs, exam.letters.length);
  const multi = exam.letters.length > 1;
  const solutionToken = exam.solutionsOpen ? await currentExamSolutionToken(ownerId, id) : null;
  const fallbackTab = defaultExamTab({ worksheet, keyed, resultCount: exam.resultCount, examDate: exam.date });
  const base = `/kurum/denemeler/${id}`;
  // "Uç değerleri ayır" sekmeler arasında açık kalır
  const uc = outliersOn(sp.outliers);
  const tabHref = (tab: string) => withOutliers(`${base}?tab=${tab}`, uc);
  // Çalışma kağıdı puanlanmaz: yalnızca cevap anahtarı (isteğe bağlı) ve kitapçık
  const sections = EXAM_SECTIONS.map((section) => ({
    ...section,
    tabs: section.tabs.filter((t) => {
      if (t.key === "similarity") return canViewSimilarity;
      if (worksheet) return t.key === "key";
      return !exam.targetStudent || ["results", "key", "scan", "txt"].includes(t.key);
    }),
  })).filter((section) => section.tabs.length > 0);
  const requestedSection = sections.find((section) => section.tabs.some((t) => t.key === sp.tab));
  const tab = requestedSection && sp.tab ? sp.tab : fallbackTab;
  const activeSection = requestedSection ?? sections.find((section) => section.tabs.some((t) => t.key === fallbackTab)) ?? sections[0];
  const courses = tab === "key" && !exam.targetStudent ? await listCourses(ownerId) : [];
  const hasBankItems = exam.secs.some((s) => s.items?.length);
  const fileBase = exam.name;
  const header = (
    <>
      <PageHeader
        title={exam.name}
        sub={
          worksheet
            ? `Çalışma kağıdı · ${fmtDate(exam.date)} · ${totalQuestions(exam.secs)} soru · puanlanmaz`
            : `${exam.targetStudent ? `Özel deneme · ${exam.targetStudent.name}` : EXAM_TYPES[exam.type]?.label ?? exam.type} · ${fmtDate(exam.date)} · ${totalQuestions(exam.secs)} soru · ${exam.wrongPer ? `${exam.wrongPer} yanlış 1 doğruyu götürür` : "yanlış doğruyu götürmez"}`
        }
        back={exam.targetStudent ? { href: `/kurum/ogrenciler/${exam.targetStudent.id}#sinavlar`, label: exam.targetStudent.name } : { href: "/kurum/denemeler", label: "Denemeler" }}
        actions={!worksheet && hasBankItems && ["analysis", "results"].includes(activeSection.key) && (
          <Link href={`${base}/benzer${sp.class ? `?${new URLSearchParams({ class: sp.class })}` : ""}`} className="btn-secondary" title="Yanlış ya da boş bırakılan sorular ile havuzdaki benzer, aynı kazanım ve aynı konu soruları; çalışma kağıdı veya deneme hazırlanır">
            Yanlışlardan tekrar
          </Link>
        )}
      />
      {sections.length > 1 && (
        <nav aria-label="Deneme bölümleri">
          <Tabs tabs={sections.map(({ key, label, tabs }) => ({ key, label, href: tabHref(tabs[0].key) }))} active={activeSection.key} />
        </nav>
      )}
      {activeSection.tabs.length > 1 && (
        <nav aria-label={activeSection.label} className="no-print mb-4 flex flex-wrap gap-x-4 gap-y-1 border-b border-rule">
          {activeSection.tabs.map(({ key, label }) => (
            <Link key={key} href={tabHref(key)} prefetch={key === "similarity" ? false : undefined} aria-current={tab === key ? "page" : undefined}
              className={`nav-link inline-flex min-h-9 items-center gap-1 border-b-2 px-1 py-1.5 text-sm ${tab === key ? "border-graphite font-semibold text-graphite" : "border-transparent text-lead hover:text-graphite"}`}>
              {label}
              <LinkPending />
            </Link>
          ))}
        </nav>
      )}
      {drift.length > 0 && <KeySync examId={id} drift={drift} results={exam.resultCount} multi={exam.secs.length > 1} />}
      {!keyed && !worksheet && tab !== "key" && (
        <p className="no-print mb-4 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800 ring-1 ring-amber-200">
          Cevap anahtarı eksik. Sonuçlar anahtar girildiğinde otomatik yeniden hesaplanır. <Link className="font-semibold underline" href={tabHref("key")}>Anahtarı gir</Link>
        </p>
      )}
    </>
  );

  if (tab === "key") {
    return (
      <>
        {header}
        <div className="no-print mb-4 flex flex-wrap items-center gap-2">
          {!exam.targetStudent && <ExamCourse examId={id} courseId={exam.courseId} courses={courses.filter((c) => c.kind !== "STUDY").map((c) => ({ id: c.id, label: `${c.classroomName} · ${c.name}` }))} />}
          {hasBankItems && (
            <SolutionsToggle examId={id} open={exam.solutionsOpen} url={exam.solutionsOpen && solutionToken ? `${await publicOrigin()}/cozum/${solutionToken}` : null} />
          )}
          {hasBankItems && !exam.resultCount && (
            <Link href={`/kurum/denemeler/havuzdan?${new URLSearchParams({ edit: id })}`} className="btn-secondary" title="Soru ekleyin, çıkarın ya da sırasını değiştirin. Sorunun kendisi soru havuzunda düzenlenir.">
              Soruları düzenle
            </Link>
          )}
          {hasBankItems && <Link href={`${base}/kitapcik`} className={worksheet ? "btn-primary" : "btn-secondary"}>{worksheet ? "Çalışma kağıdını yazdır" : "Soru kitapçığı"}</Link>}
          {(hasBankItems || keyed) && <Link href={`${base}/kitapcik?gorunum=cevap`} className="btn-secondary">Cevap anahtarını yazdır</Link>}
          {!worksheet && <Link href={`${base}/form`} target="_blank" className="btn-secondary">Optik formu yazdır</Link>}
        </div>
        <KeyTab ownerId={ownerId} id={id} exam={exam} />
      </>
    );
  }

  if (tab === "scan" || tab === "txt") {
    return (
      <>
        {header}
        {tab === "txt" ? <TxtTab ownerId={ownerId} id={id} exam={exam} /> : <ScanTab ownerId={ownerId} id={id} exam={exam} base={base} />}
      </>
    );
  }

  const report = await examReport(ownerId, id);
  if (!report) notFound();
  if (report.rows.length === 0) {
    return (
      <>
        {header}
        <Empty>
          Henüz sonuç yok. <Link className="font-semibold text-brand-600" href={tabHref("scan")}>Optik form tarayın</Link> veya{" "}
          <Link className="font-semibold text-brand-600" href={tabHref("txt")}>okuyucu dosyası yükleyin</Link>.
        </Empty>
      </>
    );
  }

  if (exam.targetStudent) {
    const row = report.rows[0];
    return (
      <>
        {header}
        <div className="card flex flex-wrap items-center justify-between gap-4 p-4">
          <div>
            <h2 className="card-title">{row.name}</h2>
            <p className="num mt-1 text-sm text-lead">{fmtNet(row.totalNet)} net · {fmtNet(row.score)} puan</p>
          </div>
          <div className="no-print flex items-center gap-3">
            <Link href={`${base}/karne/${row.id}`} className="btn-primary">Öğrenci karnesi</Link>
            <DeleteResult url={`/api/org/exams/${id}/results/${row.id}`} />
          </div>
        </div>
      </>
    );
  }

  if (tab === "similarity") {
    return (
      <>
        {header}
        <AnswerSimilarityTab ownerId={ownerId} report={report} base={base} classId={sp.class ?? ""}
          page={Number(sp.page)} studentNo={typeof sp.student === "string" ? sp.student.trim() : ""} />
      </>
    );
  }

  const classes = (await classroomsOf(ownerId)).filter((c) => report.classAvg.has(c.id));
  const classId = sp.class ?? "";
  const rows = classId ? report.rows.filter((r) => r.classId === classId) : report.rows;

  return (
    <>
      {header}
      {tab === "absent" ? (
        <AbsentTab ownerId={ownerId} id={id} base={base} fileBase={fileBase} classes={classes} classId={classId} />
      ) : tab === "plan" ? (
        <PlanTab ownerId={ownerId} id={id} base={base} classes={classes} classId={classId} />
      ) : tab === "topics" ? (
        <TopicsTab exam={exam} report={report} rows={rows} base={base} fileBase={fileBase} classes={classes} classId={classId} uc={uc} />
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
