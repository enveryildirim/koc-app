import Link from "next/link";
import { classroomsOf } from "@/modules/enrollment/server";
import { requireOwner } from "@/modules/identity/server";
import { listCourses, listTeachers, syncCourses } from "@/modules/schedule/server";
import ArchiveList from "@/shared/ui/ArchiveList";
import { COURSE_KINDS, COURSE_KIND_KEYS } from "@/modules/schedule";
import { catalogOverview } from "@/modules/catalog/server";
import { Empty, PageHeader } from "@/shared/ui/kurum";
import CourseAdmin from "@/modules/schedule/ui/CourseAdmin";
import CatalogAdmin from "@/modules/catalog/ui/CatalogAdmin";

export const dynamic = "force-dynamic";

/**
 * Dersler: dersin oluştuğu ve düzenlendiği tek yer (KROKI.md > Ders). İki görünüm:
 * - Sınıf dersleri: bütün sınıfların dersleri tek listede, sınıfa göre süzülür. `?sinif=` süzgeç, `?yeni=1` ekleme paneli,
 *   `?ders=<id>` düzenleme paneli. Ders programı, ek ders, ödev ve yıllık plan dersi buradan açılmış derslerden seçer.
 * - `?gorunum=katalog`: ders kataloğu ve düzey listesi. Ad ve kod orada değişir, her yere yansır.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ sinif?: string; yeni?: string; ders?: string; gorunum?: string }> }) {
  const ownerId = await requireOwner();
  const { sinif = "", yeni, ders, gorunum } = await searchParams;
  const tab = (active: boolean) => `-mb-px border-b-2 px-1 pb-2 text-sm font-medium ${active ? "border-graphite text-graphite" : "border-transparent text-lead hover:text-graphite"}`;
  const tabs = (catalog: boolean) => (
    <nav className="mb-4 flex gap-5 border-b border-rule">
      <Link href="/kurum/dersler" className={tab(!catalog)}>Sınıf dersleri</Link>
      <Link href="/kurum/dersler?gorunum=katalog" className={tab(catalog)}>Ders kataloğu</Link>
    </nav>
  );
  if (gorunum === "katalog") {
    const cat = await catalogOverview(ownerId);
    return (
      <>
        <PageHeader title="Dersler" sub="Kurumun ders ve düzey listesi. Sınıf dersleri, sorular ve müfredat buradaki kayıtlara bağlıdır; ad burada değişince her yerde değişir." />
        {tabs(true)}
        <CatalogAdmin subjects={cat.subjects} levels={cat.levels} kinds={COURSE_KIND_KEYS.map((k) => ({ key: k, ...COURSE_KINDS[k] }))} />
      </>
    );
  }
  await syncCourses(ownerId);
  const [classes, all, teachers, cat, archived] = await Promise.all([classroomsOf(ownerId), listCourses(ownerId), listTeachers(ownerId), catalogOverview(ownerId), listCourses(ownerId, { archived: true })]);
  const sel = classes.find((c) => c.id === sinif);
  const header = (
    <>
      <PageHeader
        title="Dersler"
        sub="Dersler sınıfa bağlıdır. Ders programı, yoklama, sözlü / yazılı, ödev ve yıllık plan dersi bu listeden seçer."
        actions={classes.length ? <Link href={`?${new URLSearchParams({ ...(sel ? { sinif: sel.id } : {}), yeni: "1" })}`} scroll={false} className="btn-primary">+ Ders ekle</Link> : undefined}
      />
      {tabs(false)}
    </>
  );
  if (!classes.length) {
    return (
      <>
        {header}
        <Empty>Önce <Link href="/kurum/siniflar?yeni=1" className="font-semibold text-brand-600">Sınıflar</Link> sayfasından sınıf ekleyin.</Empty>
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
        <Link href="/kurum/dersler" className={chip(!sel)}>
          Tümü <span className={!sel ? "text-surface/70" : "text-lead"}>{all.length}</span>
        </Link>
        {classes.map((c) => (
          <Link key={c.id} href={`/kurum/dersler?sinif=${c.id}`} className={chip(c.id === sel?.id)}>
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
        key={`${sel?.id ?? ""}|${ders ?? ""}`}
        courses={courses}
        classrooms={classes.map((c) => ({ id: c.id, name: c.name }))}
        teachers={teachers.map((t) => ({ id: t.id, name: t.name, role: t.role }))}
        catalog={cat.subjects.map((s) => ({ name: s.name, kind: s.kind }))}
        classroomId={sel?.id ?? ""}
        open={yeni === "1"}
        editId={ders}
      />
      <ArchiveList
        restoreBase="/api/kurum/dersler"
        note="Sözlü / yazılı notu olduğu için silinmeyen dersler. Aynı dersi sınıfa yeniden eklemek de arşivden geri alır."
        items={(sel ? archived.filter((c) => c.classroomId === sel.id) : archived).map((c) => ({ id: c.id, name: c.name, detail: c.classroomName, archivedAt: c.archivedAt ?? new Date().toISOString() }))}
      />
    </>
  );
}
