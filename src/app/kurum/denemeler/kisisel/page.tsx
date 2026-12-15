import Link from "next/link";
import { curriculumOutcomes } from "@/modules/curriculum/server";
import { periodCourseScopes } from "@/modules/enrollment/server";
import { findPeriodExamDraft, periodExamQuestions, periodExamRoster } from "@/modules/exams/server";
import PeriodExamBuilder from "@/modules/exams/ui/PeriodExamBuilder";
import { periodExamPreparationEnabled, requireOwner } from "@/modules/identity/server";
import { ymd } from "@/shared/date";
import { Empty, PageHeader } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

/**
 * Dönem derslerinden deneme hazırlığı. `?draft=` kayıtlı taslağı kendi döneminde açar; `?period=` dönemi değiştirir
 * (taslakta dönemde olmayan öğrenci ve dersler ayıklanıp bildirilir); `?student=` öğrenci profilinden tek öğrenciyle başlatır.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ period?: string; student?: string; draft?: string }> }) {
  const ownerId = await requireOwner();
  const back = { href: "/kurum/denemeler", label: "Denemeler" };
  if (!await periodExamPreparationEnabled(ownerId)) {
    return <>
      <PageHeader title="Dönem derslerinden deneme hazırla" back={back} />
      <Empty>Bu kurumda dönem dersleriyle deneme hazırlama kapalı. Kayıtlı denemeler listede açılmaya devam eder. <Link href="/kurum/denemeler" className="underline">Denemelere dön</Link></Empty>
    </>;
  }
  const [{ period, student, draft: draftId }, scopes] = await Promise.all([searchParams, periodCourseScopes(ownerId)]);
  const draft = draftId ? await findPeriodExamDraft(ownerId, draftId) : null;
  const keyOf = (scope: { academicYearId: string; term: number }) => `${scope.academicYearId}:${scope.term}`;
  const selected = scopes.find((scope) => keyOf(scope) === period)
    ?? (draft ? scopes.find((scope) => keyOf(scope) === keyOf(draft.data)) : undefined)
    ?? scopes.find((scope) => scope.active) ?? scopes[0];
  const [roster, outcomes, questions] = selected ? await Promise.all([
    periodExamRoster(ownerId, { academicYearId: selected.academicYearId, term: selected.term }),
    curriculumOutcomes(ownerId),
    draft ? periodExamQuestions(ownerId, [...draft.data.sets, ...draft.data.excluded].flatMap((set) => set.items)) : [],
  ]) : [null, [], []];
  const onlyStudent = draft ? undefined : roster?.students.find(({ id }) => id === student);
  const title = draft ? draft.data.name || "Adsız taslak" : "Dönem derslerinden deneme hazırla";
  // Taslak başka döneme taşınırken dönem bilgisi taslağa yazılır (kaydedilince).
  const builderDraft = draft && selected ? { ...draft, data: { ...draft.data, academicYearId: selected.academicYearId, term: selected.term }, questions } : null;
  return (
    <>
      <PageHeader title={title} sub={draft ? "Taslak" : undefined} back={back} />
      {draftId && !draft && <p role="alert" className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Taslak bulunamadı. Silinmiş ya da deneme olarak oluşturulmuş olabilir. Yeni bir hazırlık açıldı.</p>}
      {roster && selected ? (
        <div className="space-y-4">
          <form className="no-print flex flex-wrap items-end gap-2">
            {draft && <input type="hidden" name="draft" value={draft.id} />}
            <label className="grid gap-1 text-sm">Kayıt dönemi
              <select name="period" defaultValue={keyOf(selected)} className="input">
                {scopes.map((scope) => <option key={keyOf(scope)} value={keyOf(scope)}>{scope.year}–{scope.year + 1} · {scope.term}. dönem</option>)}
              </select>
            </label>
            <button className="btn-secondary">Dönemi aç</button>
            {draft && <span className="text-xs text-lead">Dönemi değiştirirseniz bu dönemde olmayan öğrenci ve dersler ayıklanır.</span>}
          </form>
          <PeriodExamBuilder key={`${keyOf(selected)}:${draft?.id ?? ""}:${draft?.revision ?? ""}:${onlyStudent?.id ?? ""}`} {...roster}
            institutionId={ownerId} academicYearId={selected.academicYearId} term={selected.term} date={ymd()}
            periodLabel={`${selected.year}–${selected.year + 1}, ${selected.term}. kayıt dönemi`}
            initialStudentIds={onlyStudent ? [onlyStudent.id] : undefined} draft={builderDraft}
            outcomes={outcomes.map(({ id, subjectId, topic }) => ({ id, subjectId: subjectId ?? null, topic }))} />
        </div>
      ) : <Empty>Deneme hazırlamak için dönemin ders listesini aktarın. <Link href="/kurum/ogrenciler/donem-dersleri" className="underline">Dönemlik ders aktarımı</Link></Empty>}
    </>
  );
}
