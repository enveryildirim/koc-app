import Link from "next/link";
import { curriculumOutcomes } from "@/modules/curriculum/server";
import { periodCourseScopes } from "@/modules/enrollment/server";
import { periodExamRoster } from "@/modules/exams/server";
import PeriodExamBuilder from "@/modules/exams/ui/PeriodExamBuilder";
import { requireOwner } from "@/modules/identity/server";
import { ymd } from "@/shared/date";
import { Empty, PageHeader } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const ownerId = await requireOwner();
  const [{ period }, scopes] = await Promise.all([searchParams, periodCourseScopes(ownerId)]);
  const keyOf = (scope: (typeof scopes)[number]) => `${scope.academicYearId}:${scope.term}`;
  const selected = scopes.find((scope) => keyOf(scope) === period) ?? scopes.find((scope) => scope.active) ?? scopes[0];
  const [roster, outcomes] = selected ? await Promise.all([
    periodExamRoster(ownerId, { academicYearId: selected.academicYearId, term: selected.term }),
    curriculumOutcomes(ownerId),
  ]) : [null, []];
  return (
    <>
      <PageHeader title="Dönem derslerinden kişisel kitapçık" back={{ href: "/kurum/denemeler/yeni", label: "Yeni deneme" }} />
      {roster && selected ? (
        <div className="space-y-4">
          <form className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-sm">Kayıt dönemi
              <select name="period" defaultValue={keyOf(selected)} className="input">
                {scopes.map((scope) => <option key={keyOf(scope)} value={keyOf(scope)}>{scope.year}–{scope.year + 1} · {scope.term}. dönem</option>)}
              </select>
            </label>
            <button className="btn-secondary">Dönemi aç</button>
          </form>
          <PeriodExamBuilder key={keyOf(selected)} {...roster} academicYearId={selected.academicYearId} term={selected.term}
            date={ymd()} outcomes={outcomes.map(({ id, subjectId, topic }) => ({ id, subjectId: subjectId ?? null, topic }))} />
        </div>
      ) : <Empty>Kitapçık hazırlamak için dönemin ders listesini aktarın. <Link href="/kurum/ogrenciler/donem-dersleri" className="underline">Dönemlik ders aktarımı</Link></Empty>}
    </>
  );
}
