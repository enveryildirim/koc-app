import Link from "next/link";
import { redirect } from "next/navigation";
import { ymd } from "@/shared/date";
import { classroomsOf } from "@/modules/enrollment/server";
import { requireOwner } from "@/modules/identity/server";
import { listAssessments, listRubrics } from "@/modules/assessment/server";
import { listCourses } from "@/modules/schedule/server";
import { PageHeader } from "@/shared/ui/kurum";
import FirstUse from "@/shared/ui/FirstUse";
import AssessmentList from "@/modules/assessment/ui/AssessmentList";
import { OutlierToggle, withOutliers } from "@/shared/ui/Outliers";
import { outliersOn } from "@/shared/stats";
import NewAssessmentForm from "@/modules/assessment/ui/NewAssessmentForm";

export const dynamic = "force-dynamic";

type SP = Promise<{ tab?: string; class?: string; outliers?: string }>;

const base = "/kurum/degerlendirme";
const rubricsHref = "/kurum/puan-cetvelleri";

/** Sözlü, yazılı ve uygulama değerlendirmeleri; puan cetvelleri (yönetici). */
export default async function Page({ searchParams }: { searchParams: SP }) {
  const ownerId = await requireOwner();
  const { tab = "list", class: classId = "", outliers } = await searchParams;
  if (tab === "rubrics") redirect(rubricsHref);

  const uc = outliersOn(outliers);
  const params = new URLSearchParams(classId ? { class: classId } : {});
  const listHref = withOutliers(classId ? `${base}?${params}` : base, uc);
  params.set("tab", "new");
  const newHref = withOutliers(`${base}?${params}`, uc);
  const rubricsLink = <Link href={rubricsHref} className="btn-secondary max-[374px]:px-2">Puan cetvelleri</Link>;
  const newLink = <Link href={newHref} className="btn-primary max-[374px]:px-2">Yeni değerlendirme</Link>;
  const creating = tab === "new";
  const items = creating ? [] : await listAssessments(ownerId, classId ? { classroomId: classId } : {});

  if (creating || (!items.length && !classId)) {
    const [courses, rubrics] = await Promise.all([listCourses(ownerId), listRubrics(ownerId)]);
    const start = !rubrics.length ? {
      title: "Puan cetveli gerekli",
      description: "İlk değerlendirmenizi başlatmak için bir puan cetveli ekleyin.",
      action: <Link href={rubricsHref} className="btn-primary">Puan cetvellerini aç</Link>,
    } : !courses.length ? {
      title: "Ders gerekli",
      description: "Öğrencileri puanlayabilmek için önce bir sınıfa ders ekleyin.",
      action: <Link href="/kurum/dersler" className="btn-primary">Derslere git</Link>,
    } : null;

    return (
      <>
        <PageHeader
          title={creating ? "Yeni değerlendirme" : "Sözlü ve yazılı"}
          back={creating ? { href: listHref, label: "Sözlü ve yazılı" } : undefined}
          actions={rubrics.length ? rubricsLink : undefined}
        />
        {creating && !start ? (
          <div className="max-w-xl">
            <NewAssessmentForm
              courses={courses.map((c) => ({ id: c.id, name: c.name, classroom: c.classroomName, kind: c.kind }))}
              rubrics={rubrics}
              topics={[]}
              today={ymd()}
              nextBase={base}
            />
          </div>
        ) : (
          <FirstUse
            title={creating ? (start?.title ?? "") : "Sözlü ve yazılı notlarına başlayın"}
            steps={creating ? undefined : [
              "Puan cetveli seçin.",
              "Ders ve tarih seçip değerlendirmeyi açın.",
              "Öğrenci puanlarını girin.",
            ]}
            actions={start?.action ?? newLink}
          >
            {creating ? start?.description : (
              <>
                Sözlü, yazılı veya uygulama notlarını puan cetveliyle verin. Öğretmenler kendi derslerinin notunu telefondan da girer.
                {start && <> <b className="font-semibold text-graphite">{start.title}:</b> {start.description}</>}
              </>
            )}
          </FirstUse>
        )}
      </>
    );
  }

  const classes = await classroomsOf(ownerId);
  const selectedClass = classes.find((c) => c.id === classId);
  const filters = (
    <div className="border-b border-rule bg-paper/60 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-lg leading-tight font-semibold">Değerlendirmeler</h2>
        <span className="num text-sm text-lead">{items.length} kayıt</span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <form action={base} method="get" className="flex max-w-full flex-wrap items-center gap-2">
          <label htmlFor="assessment-class" className="text-sm font-medium">Sınıf</label>
          <select id="assessment-class" name="class" defaultValue={classId} className="input w-auto max-w-full">
            <option value="">Tüm sınıflar</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {uc && <input type="hidden" name="outliers" value="1" />}
          <button className="btn-secondary">Göster</button>
        </form>
        {classId && <Link href={withOutliers(base, uc)} className="btn px-2 text-lead hover:text-graphite">Filtreyi temizle</Link>}
        {items.length > 0 && <div className="sm:ml-auto"><OutlierToggle on={uc} href={withOutliers(listHref, !uc)} /></div>}
      </div>
    </div>
  );

  return (
    <>
      <PageHeader title="Sözlü ve yazılı" actions={<>{rubricsLink}<Link href={`${base}/yazili-aktarim`} className="btn-secondary max-[374px]:px-2">Excel’den yazılı aktar</Link>{newLink}</>} />
      <AssessmentList
        items={items}
        trim={uc}
        hrefBase={base}
        header={filters}
        empty={selectedClass ? `${selectedClass.name} sınıfında değerlendirme yok.` : "Seçilen sınıfta değerlendirme yok."}
      />
    </>
  );
}
