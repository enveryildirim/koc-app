import Link from "next/link";
import { isAccountOwner, requireManager } from "@/modules/identity/server";
import { academicYearDeletionBlocker, classroomsOf, listAcademicTerms, listAcademicYears, previewAcademicYearTransfer } from "@/modules/enrollment/server";
import AcademicTermsEditor from "@/modules/enrollment/ui/AcademicTermsEditor";
import { experienceFor } from "../_turler/sunucu";
import { academicYearLabel, defaultAcademicYear } from "@/modules/enrollment/academicYear";
import { AcademicYearActions, AcademicYearCreate, AcademicYearTransferForm } from "@/modules/enrollment/ui/AcademicYearManager";
import { fmtDay } from "@/shared/date";
import { PageHeader } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const ownerId = await requireManager();
  const [years, { year }, canManage] = await Promise.all([listAcademicYears(ownerId), searchParams, isAccountOwner()]);
  const active = years.find((y) => y.active);
  const selected = years.find((y) => y.id === year) ?? active ?? years[0];
  const isNext = !!(selected && active && selected.startsOn > active.endsOn);
  const canPrepare = canManage && (!active || isNext);
  const [classes, preview, sourceClasses, deletionBlocker, terms, experience] = await Promise.all([
    selected ? classroomsOf(ownerId, { academicYearId: selected.id }) : Promise.resolve([]),
    canManage && isNext && active && selected ? previewAcademicYearTransfer(ownerId, active.id, selected.id) : null,
    isNext && active ? classroomsOf(ownerId, { academicYearId: active.id }) : Promise.resolve([]),
    canPrepare && selected ? academicYearDeletionBlocker(ownerId, selected.id) : null,
    selected ? listAcademicTerms(ownerId, selected.id) : Promise.resolve([]),
    experienceFor(ownerId),
  ]);
  const initial = years.length ? years[0].year + 1 : defaultAcademicYear();

  return (
    <>
      <PageHeader title="Eğitim yılları" sub="Sınıfları hazırlayın, öğrenci yerleşimlerini kaydedin ve çalışma yılını etkinleştirin." />
      <div className="grid items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside className="space-y-4">
          {years.length > 0 && (
            <nav aria-label="Eğitim yılı seçin" className="card overflow-hidden divide-y divide-rule">
              {years.map((y) => (
                <Link key={y.id} href={`?year=${y.id}`} aria-current={y.id === selected?.id ? "page" : undefined}
                  className={`flex justify-between gap-2 px-4 py-3 text-sm ${y.id === selected?.id ? "bg-paper font-semibold text-brand-700" : "hover:bg-paper"}`}>
                  {academicYearLabel(y.year)}
                  {y.active && <span className="text-xs font-medium text-lead">Aktif</span>}
                </Link>
              ))}
            </nav>
          )}
          {canManage && <AcademicYearCreate initial={initial} />}
        </aside>
        {selected ? (
          <div className="min-w-0 space-y-4">
            <section className="card border-l-4 border-l-brand-500 px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold">{academicYearLabel(selected.year)}</h2>
                  <p className="mt-1 text-sm text-lead">{fmtDay(selected.startsOn)} – {fmtDay(selected.endsOn)} · {classes.length} sınıf</p>
                </div>
                <Link href={`/kurum/siniflar?year=${selected.id}`} className="btn-secondary">Sınıfları aç</Link>
              </div>
              {canPrepare && (
                <AcademicYearActions key={selected.id} id={selected.id} label={academicYearLabel(selected.year)}
                  deletionBlocker={deletionBlocker}
                  sourceClasses={sourceClasses.map(({ id, name }) => ({ id, name }))}
                  targetClasses={classes.map(({ id, name }) => ({ id, name }))} />
              )}
            </section>
            <AcademicTermsEditor key={selected.id} yearId={selected.id} startsOn={selected.startsOn} endsOn={selected.endsOn}
              initial={terms.map(({ id, name, startsOn, endsOn }) => ({ id, name, startsOn, endsOn }))}
              suggested={experience.terms} label={experience.labels.term} editable={canManage} />
            {preview && active && (
              <AcademicYearTransferForm key={`${selected.id}/${preview.students.map((st) => st.id).join(",")}`} id={selected.id} sourceId={active.id} preview={preview} />
            )}
          </div>
        ) : <p className="card px-5 py-4 text-sm text-lead">İlk eğitim yılı oluşturulduğunda sınıfları burada yönetebilirsiniz.</p>}
      </div>
    </>
  );
}
