import Link from "next/link";
import { currentPeriodScope, periodCourseRoster } from "@/modules/enrollment/server";
import { schoolYearLabel } from "@/modules/planning";
import ExportButton from "@/shared/ui/ExportButton";
import { Empty, td, th } from "@/shared/ui/kurum";

/**
 * Raporlar → Ders dağılımı (açık lise): kayıt döneminde her dersi kaç öğrencinin aldığı, kredisi ve türü.
 * Öğrenci sayısı en çok olan ders üstte; ders adı hazırlık matrisinde o dersin öğrencilerini açar.
 */
export default async function Distribution({ ownerId, requested }: { ownerId: string; requested?: string }) {
  const { scope, scopes } = await currentPeriodScope(ownerId, requested);
  if (!scope) {
    return <Empty>Bu dönemin dersleri henüz aktarılmadı. <Link href="/kurum/ogrenciler/donem-dersleri" className="underline">Dönemlik ders aktarımı</Link></Empty>;
  }
  const roster = await periodCourseRoster(ownerId, scope.academicYearId, scope.term);
  const counts = new Map<string, number>();
  for (const student of roster.students) for (const id of student.subjectIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  const subjects = roster.subjects
    .map((s) => ({ ...s, students: counts.get(s.id) ?? 0 }))
    .sort((a, b) => b.students - a.students || a.name.localeCompare(b.name, "tr"));
  const key = `${scope.academicYearId}:${scope.term}`;
  const label = `${schoolYearLabel(roster.year)} · ${scope.term}. dönem`;
  const credits = roster.students.map((student) => student.subjectIds.reduce((sum, id) => sum + (roster.subjects.find((s) => s.id === id)?.credit ?? 0), 0));
  const avgCredit = credits.length ? Math.round((credits.reduce((a, b) => a + b, 0) / credits.length) * 10) / 10 : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {scopes.length > 1 ? (
          <form action="/kurum/analiz" className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="tab" value="distribution" />
            <label className="label">Kayıt dönemi
              <select name="donem" className="input mt-1" defaultValue={key}>
                {scopes.map((s) => <option key={s.key} value={s.key}>{schoolYearLabel(s.year)} · {s.term}. dönem</option>)}
              </select>
            </label>
            <button className="btn-secondary">Göster</button>
          </form>
        ) : <p className="text-sm text-lead">{label}</p>}
        <ExportButton
          fileName={`ders-dagilimi-${roster.year}-${scope.term}`}
          headers={["Ders", "Kod", "Tür", "Kredi", "Öğrenci"]}
          rows={subjects.map((s) => [s.name, s.code, s.category, s.credit, s.students])}
        />
      </div>
      <p className="text-sm text-lead">
        {roster.students.length} öğrenci, {subjects.length} ders. Öğrenci başına ortalama {(roster.students.length ? Math.round((roster.students.reduce((sum, s) => sum + s.subjectIds.length, 0) / roster.students.length) * 10) / 10 : 0)} ders
        {avgCredit !== null && `, ${avgCredit} kredi`}.
      </p>
      <div className="overflow-x-auto rounded-lg ring-1 ring-rule">
        <table className="w-full text-sm">
          <thead className="bg-mist">
            <tr><th className={th}>Ders</th><th className={th}>Kod</th><th className={th}>Tür</th><th className={`${th} text-right`}>Kredi</th><th className={`${th} text-right`}>Öğrenci</th></tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {subjects.map((s) => (
              <tr key={s.id}>
                <td className={td}><Link href={`/kurum/hazirlik?${new URLSearchParams({ ders: s.id, ...(requested === key ? { donem: key } : {}) })}`} className="font-medium hover:underline">{s.name}</Link></td>
                <td className={`${td} text-lead`}>{s.code || "—"}</td>
                <td className={`${td} text-lead`}>{s.category || "—"}</td>
                <td className={`${td} num text-right`}>{s.credit ?? "—"}</td>
                <td className={`${td} num text-right font-semibold`}>{s.students}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
