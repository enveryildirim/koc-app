import Link from "next/link";
import { requireManager } from "@/modules/identity/server";
import { CURRICULUM_COLUMNS, curriculumGradeOptions, curriculumMarkdown, gradeLabel, normGrade, subjectKey } from "@/modules/curriculum";
import { unlinkedTopics } from "@/modules/question-bank/server";
import { allCurriculum, curriculumSets } from "@/modules/curriculum/server";
import { catalogNames } from "@/modules/catalog/server";
import CurriculumEditor from "@/modules/curriculum/ui/CurriculumEditor";
import CurriculumImport from "@/modules/curriculum/ui/CurriculumImport";
import CurriculumMarkdownCopy from "@/modules/curriculum/ui/CurriculumMarkdownCopy";
import CurriculumPicker from "@/modules/curriculum/ui/CurriculumPicker";
import ActionMenu, { menuItem } from "@/shared/ui/ActionMenu";
import ExportButton from "@/shared/ui/ExportButton";
import { PageHeader } from "@/shared/ui/kurum";
import FirstUse from "@/shared/ui/FirstUse";
import { LinkPending } from "@/shared/ui/LinkPending";
import ClassTracking from "./ClassTracking";
import TopicTable from "./TopicTable";

export const dynamic = "force-dynamic";

type SP = Promise<{ subject?: string; grade?: string; tab?: string; new?: string; upload?: string }>;

const q = (p: Record<string, string>) => {
  const s = new URLSearchParams(p).toString();
  return s ? `/kurum/mufredat?${s}` : "/kurum/mufredat";
};

/**
 * Müfredat: (ders, düzey) başına konu listeleri. Yeni sette ders ve düzey ders kataloğundan seçilir (Dersler → Ders kataloğu;
 * KROKI.md > Müfredat konusu). İçe aktarmada katalogda olmayan ders / düzey kataloğa eklenir.
 */
export default async function Page({ searchParams }: { searchParams: SP }) {
  const ownerId = await requireManager();
  const sp = await searchParams;
  const [sets, all, unlinked] = await Promise.all([
    curriculumSets(ownerId),
    allCurriculum(ownerId),
    unlinkedTopics(ownerId),
  ]);
  const current = sp.new ? undefined : sets.find((s) => s.subject === sp.subject && s.grade === sp.grade) ?? sets[0];
  const tab = sp.tab === "edit" || sp.tab === "tracking" ? sp.tab : "topics";
  const view: Record<string, string> = tab === "topics" ? {} : { tab };
  const catalog = sp.new || sp.upload || !sets.length ? await catalogNames(ownerId) : null;
  const subjectNames = catalog?.subjects ?? [];
  const grades = catalog ? curriculumGradeOptions(catalog.grades, sets.map((s) => s.grade)) : [];

  // Havuzda sorusu olup müfredatı hiç girilmemiş ders / düzeyler (sorular kazanıma bağlanamıyor)
  const setKey = (subject: string, grade: string) => `${subjectKey(subject)}|${normGrade(grade)}`;
  const haveSets = new Set(sets.map((s) => setKey(s.subject, s.grade)));
  const missing = new Map<string, { subject: string; grade: string; count: number }>();
  for (const u of unlinked) {
    const k = setKey(u.subject, u.grade);
    if (haveSets.has(k)) continue;
    let m = missing.get(k);
    if (!m) missing.set(k, (m = { subject: u.subject, grade: normGrade(u.grade), count: 0 }));
    m.count += u.count;
  }
  const missingNote = missing.size > 0 && (
    <details className="mb-3 text-sm text-lead">
      <summary className="cursor-pointer rounded-md py-1">Soru havuzunda müfredatı eksik dersler ({missing.size})</summary>
      <div className="mt-1 rounded-md bg-paper px-3 py-2">
        {[...missing.values()].map((m, i) => (
          <span key={i}>
            {i > 0 && " · "}
            {m.subject} {m.grade ? gradeLabel(m.grade) : "(düzeysiz)"}{" "}
            <Link href={`/kurum/soru-havuzu?${new URLSearchParams({ subject: m.subject, missing: "kazanim" })}`} className="underline">{m.count} soru</Link>
          </span>
        ))}
        <p className="mt-0.5 text-xs">
          Müfredatı <Link href={q({ new: "1" })} className="underline">ekleyince</Link> konu adı eşleşen sorular kazanıma bağlanır.
        </p>
      </div>
    </details>
  );

  const exportRows = all.map((r) => [r.subject, gradeLabel(r.grade), r.unit, r.topic, r.code, r.outcome, r.weeks]);
  const setRows = current ? all.filter((r) => r.subject === current.subject && r.grade === current.grade) : [];
  const markdown = curriculumMarkdown(setRows);
  // İçe aktarma paneli açıkken seçili set ve sekme korunur.
  const base: Record<string, string> = current ? { subject: current.subject, grade: current.grade } : {};
  const here: Record<string, string> = sp.new ? { new: "1" } : { ...base, ...view };
  const uploadFormat = sp.upload === "markdown" ? "markdown" : "excel";
  const importPanel = (
    <CurriculumImport
      key={uploadFormat}
      format={uploadFormat}
      closeHref={sp.upload ? q(here) : undefined}
      courseNames={subjectNames}
      grades={grades}
      existing={sets}
    />
  );
  const header = (
    <PageHeader
      title="Müfredat"
      actions={
        <>
          <ActionMenu label="Aktar" alignOnMobile="left">
            <Link href={q({ ...here, upload: "1" })} scroll={false} className={menuItem}>Excel&apos;den yükle</Link>
            {all.length > 0 && <ExportButton className={menuItem} fileName="müfredat" headers={CURRICULUM_COLUMNS.map((c) => c.label)} rows={exportRows} label="Excel'e aktar" sheet="Müfredat" />}
            <Link href={q({ ...here, upload: "markdown" })} scroll={false} className={menuItem}>Markdown’dan yükle</Link>
            {markdown && current && <CurriculumMarkdownCopy key={q({ subject: current.subject, grade: current.grade })} markdown={markdown} />}
            <ExportButton className={menuItem} fileName="müfredat şablonu" headers={CURRICULUM_COLUMNS.map((c) => c.label)} rows={[["Matematik", "8. sınıf", "1. Ünite: Sayılar ve İşlemler", "Çarpanlar ve Katlar", "M.8.1.1", "Pozitif tam sayıların çarpanlarını bulur.", 3]]} label="Boş şablon indir" sheet="Müfredat" />
          </ActionMenu>
          <Link href={q({ new: "1" })} className="btn-primary">+ Müfredat ekle</Link>
        </>
      }
    />
  );

  if (!sets.length && !sp.new) {
    return (
      <div>
        {header}
        <div className="mb-4">
          <FirstUse title="Müfredatı ekleyin" actions={<Link href={q({ new: "1" })} className="btn-secondary">Elle gir</Link>}>
            Müfredat derslerin ünite, konu ve kazanım listesidir. Yıllık plan konuları buradan alır; soru havuzundaki sorular kazanımlarla
            eşleşir. Aktar menüsünden Excel veya Markdown yükleyebilir, örnek müfredatı kullanabilir ya da konuları elle girebilirsiniz.
          </FirstUse>
        </div>
        {importPanel}
        {missingNote}
      </div>
    );
  }

  const pickerSets = sets.map(({ subject, grade, topics }) => ({ subject, grade, topics, href: q({ subject, grade, ...view }) }));
  const links = [
    { key: "topics", label: "Konular", href: q(base) },
    { key: "tracking", label: "Sınıf takibi", href: q({ ...base, tab: "tracking" }) },
  ];

  return (
    <div>
      {header}
      {sp.upload && importPanel}
      {missingNote}
      <div className={`grid gap-4 ${pickerSets.length ? "lg:grid-cols-[220px_minmax(0,1fr)]" : ""}`}>
        {pickerSets.length > 0 && <CurriculumPicker sets={pickerSets} selected={current} />}
        <div className="min-w-0">
          {!current ? (
            <>
              <h2 className="mb-3 card-title">Yeni müfredat</h2>
              <CurriculumEditor key="yeni" rows={[]} courseNames={subjectNames} grades={grades} />
            </>
          ) : (
            <>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <h2 className="min-w-0 text-lg font-semibold wrap-anywhere">
                  {current.subject} <span className="font-normal text-lead">· {gradeLabel(current.grade)}</span>
                </h2>
                <Link href={tab === "edit" ? q(base) : q({ ...base, tab: "edit" })} className="btn-secondary no-print">
                  {tab === "edit" ? "Konulara dön" : "Konuları düzenle"}
                  <LinkPending />
                </Link>
              </div>
              <nav aria-label="Müfredat görünümü" className="no-print mb-3 flex flex-wrap gap-x-5 border-b border-rule">
                {links.map(({ key, label, href }) => {
                  const active = key === (tab === "edit" ? "topics" : tab);
                  return (
                    <Link
                      key={key}
                      href={href}
                      aria-current={active ? (tab === "edit" ? "location" : "page") : undefined}
                      className={`inline-flex min-h-11 items-center gap-1 border-b-2 px-0.5 text-sm lg:min-h-9 ${active ? "border-graphite font-semibold text-graphite" : "border-transparent text-lead hover:text-graphite"}`}
                    >
                      {label}
                      <LinkPending />
                    </Link>
                  );
                })}
              </nav>
              {tab === "tracking" ? (
                <ClassTracking ownerId={ownerId} subject={current.subject} grade={current.grade} setRows={setRows} />
              ) : tab === "edit" ? (
                <CurriculumEditor
                  key={q(base)}
                  subject={current.subject}
                  grade={current.grade}
                  rows={setRows.map(({ unit, topic, code, outcome, weeks }) => ({ unit, topic, code, outcome, weeks }))}
                />
              ) : (
                <TopicTable rows={setRows} />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
