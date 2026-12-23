import Link from "next/link";
import { classPeriodCourses, classroomsOf, listAcademicYears } from "@/modules/enrollment/server";
import { schoolYearLabel } from "@/modules/planning";
import AcademicYearLinks from "@/modules/enrollment/ui/AcademicYearLinks";
import { hasCapability, requireUser } from "@/modules/identity/server";
import { listCourses, listTeachers, syncCourses } from "@/modules/schedule/server";
import ArchiveList from "@/shared/ui/ArchiveList";
import { COURSE_KINDS, COURSE_KIND_KEYS } from "@/modules/schedule";
import { catalogOverview } from "@/modules/catalog/server";
import { PageHeader, Tabs } from "@/shared/ui/kurum";
import FirstUse from "@/shared/ui/FirstUse";
import CourseAdmin from "@/modules/schedule/ui/CourseAdmin";
import PeriodCoursePicker from "@/modules/schedule/ui/PeriodCoursePicker";
import CatalogAdmin from "@/modules/catalog/ui/CatalogAdmin";

export const dynamic = "force-dynamic";

/**
 * Dersler: dersin oluştuğu ve düzenlendiği tek yer (KROKI.md > Ders). İki görünüm:
 * - Sınıf dersleri: bütün sınıfların dersleri tek listede, sınıfa göre süzülür. `?class=` süzgeç, `?new=1` ekleme paneli,
 *   `?course=<id>` düzenleme paneli, `?period=1` (sınıf seçiliyken) öğrencilerin AÖL derslerinden seçip ekleme paneli. Ders programı, ek ders, ödev ve yıllık plan dersi buradan açılmış derslerden seçer.
 * - `?view=catalog`: ders kataloğu ve düzey listesi. Ad ve kod orada değişir, her yere yansır.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ class?: string; new?: string; course?: string; period?: string; view?: string; year?: string }> }) {
  const user = await requireUser();
  const ownerId = user.id;
  const [{ class: classId = "", new: adding, course: courseId, period, view, year }, years] = await Promise.all([searchParams, listAcademicYears(ownerId)]);
  const selected = years.find((y) => y.id === year) ?? years.find((y) => y.active);
  const academicYearId = selected?.id;
  const href = (params: Record<string, string> = {}) => `/kurum/dersler?${new URLSearchParams({ ...(academicYearId ? { year: academicYearId } : {}), ...params })}`;
  // Ders kataloğu (ad, kod, düzey) kurum tanımıdır: yalnız kurum yöneticisi görür
  const tabs = (catalog: boolean) => user.manager && (
    <Tabs
      active={catalog ? "catalog" : "classes"}
      tabs={[
        { key: "classes", label: "Sınıf dersleri", href: href() },
        { key: "catalog", label: "Ders kataloğu", href: "/kurum/dersler?view=catalog" },
      ]}
    />
  );
  if (view === "catalog" && user.manager) {
    const cat = await catalogOverview(ownerId);
    return (
      <>
        <PageHeader title="Dersler" sub="Ders ve düzey listesi; ad burada değişince her yerde değişir" />
        {tabs(true)}
        <CatalogAdmin subjects={cat.subjects} levels={cat.levels} kinds={COURSE_KIND_KEYS.map((k) => ({ key: k, ...COURSE_KINDS[k] }))} />
      </>
    );
  }
  await syncCourses(ownerId);
  const [classes, all, teachers, cat, archived] = await Promise.all([classroomsOf(ownerId, { academicYearId }), listCourses(ownerId, { academicYearId }), listTeachers(ownerId), catalogOverview(ownerId), listCourses(ownerId, { academicYearId, archived: true })]);
  const sel = classes.find((c) => c.id === classId);
  const offer = sel && (await hasCapability(ownerId, "periodCourses")) ? await classPeriodCourses(ownerId, sel.id) : null;
  const periodHref = sel && offer?.subjects.length ? href({ class: sel.id, period: "1" }) : undefined;
  const header = (
    <>
      <PageHeader
        title="Dersler"
        sub="Sınıfların dersleri; program, yoklama, ödev ve plan buradan seçer"
        actions={classes.length ? (
          <>
            {periodHref && <Link href={periodHref} scroll={false} className="btn-secondary">AÖL derslerinden ekle</Link>}
            <Link href={href({ ...(sel ? { class: sel.id } : {}), new: "1" })} scroll={false} className="btn-primary">+ Ders ekle</Link>
          </>
        ) : undefined}
      />
      {tabs(false)}
      <AcademicYearLinks years={years} selected={academicYearId} href={(id) => href({ year: id })} />
    </>
  );
  if (!classes.length) {
    return (
      <>
        {header}
        <FirstUse title="Dersler sınıflara bağlıdır" actions={<Link href="/kurum/siniflar?new=1" className="btn-primary">Sınıf ekle</Link>}>
          Her sınıfta okutulan dersleri burada tanımlarsınız. Bu eğitim yılında henüz sınıf yok; önce Sınıflar sayfasından sınıf ekleyin.
        </FirstUse>
      </>
    );
  }
  const count = (id: string) => all.filter((c) => c.classroomId === id).length;
  const chip = (active: boolean) => `rounded-full px-3 py-1 text-sm font-medium ${active ? "bg-graphite text-surface" : "bg-surface ring-1 ring-rule"}`;
  const courses = sel ? all.filter((c) => c.classroomId === sel.id) : all;
  return (
    <>
      {header}
      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        <Link href={href()} className={chip(!sel)}>
          Tümü <span className={!sel ? "text-surface/70" : "text-lead"}>{all.length}</span>
        </Link>
        {classes.map((c) => (
          <Link key={c.id} href={href({ class: c.id })} className={chip(c.id === sel?.id)}>
            {c.name} <span className={c.id === sel?.id ? "text-surface/70" : "text-lead"}>{count(c.id)}</span>
          </Link>
        ))}
        {sel && (
          <Link href={`/kurum/siniflar/${sel.id}`} className="ml-auto text-[13px] font-medium text-brand-600 hover:underline">
            {sel.name} sınıf sayfası
          </Link>
        )}
      </div>
      <CourseAdmin
        key={`${sel?.id ?? ""}|${courseId ?? ""}`}
        courses={courses}
        classrooms={classes.map((c) => ({ id: c.id, name: c.name }))}
        teachers={teachers.map((t) => ({ id: t.id, name: t.name, role: t.role }))}
        catalog={cat.subjects.map((s) => ({ name: s.name, kind: s.kind }))}
        classroomId={sel?.id ?? ""}
        open={adding === "1"}
        editId={courseId}
        academicYearId={academicYearId}
        periodHref={periodHref}
      />
      {sel && offer && periodHref && (
        <PeriodCoursePicker
          key={`period-${sel.id}`}
          classroom={{ id: sel.id, name: sel.name }}
          term={`${schoolYearLabel(offer.year)} ${offer.term}.`}
          subjects={offer.subjects.map((s) => ({ ...s, added: courses.some((c) => c.name === s.name) }))}
          open={period === "1"}
          closeHref={href({ class: sel.id })}
        />
      )}
      <ArchiveList
        restoreBase="/api/org/courses"
        note="Sözlü / yazılı notu olduğu için silinmeyen dersler. Aynı dersi sınıfa yeniden eklemek de arşivden geri alır."
        items={(sel ? archived.filter((c) => c.classroomId === sel.id) : archived).map((c) => ({ id: c.id, name: c.name, detail: c.classroomName, archivedAt: c.archivedAt ?? new Date().toISOString() }))}
      />
    </>
  );
}
