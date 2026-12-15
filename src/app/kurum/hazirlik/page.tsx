import Link from "next/link";
import { hasCapability, requireUser } from "@/modules/identity/server";
import { daysLeftLabel, schoolYearLabel } from "@/modules/planning";
import { nextOfficialExam } from "@/modules/planning/server";
import { fmtDay, ymd } from "@/shared/date";
import { filterReadinessStudents, isReadinessStatus, READINESS_LABELS, READINESS_STATUSES } from "@/modules/reporting";
import { readinessOverview } from "@/modules/reporting/server";
import { READINESS_TONES, ReadinessChip } from "@/modules/reporting/ui/readiness/ReadinessChip";
import ReadinessThresholdsForm from "@/modules/reporting/ui/readiness/ReadinessThresholdsForm";
import FilterPanel from "@/shared/ui/FilterPanel";
import { Empty, Kpi, PageHeader, Tabs, td, th } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

type SP = Promise<{ donem?: string; view?: string; ders?: string; durum?: string; q?: string }>;

/**
 * Açık lise hazırlık matrisi: her öğrencinin bu dönemki dersleri ve son dönem denemesi puanı, eşiklere göre renkli.
 * "Öğrenciler" görünümü hazır olmayan dersi çok olan öğrenciden başlar; "Dersler" görünümü ders bazında dağılımı verir.
 */
export default async function Page({ searchParams }: { searchParams: SP }) {
  const user = await requireUser();
  const ownerId = user.id;
  if (!await hasCapability(ownerId, "readiness")) {
    return <Empty>Hazırlık matrisi bu birimde kapalı. <Link href="/kurum" className="underline">Özete dön</Link></Empty>;
  }
  const sp = await searchParams;
  const [data, officialExam] = await Promise.all([readinessOverview(ownerId, sp.donem), nextOfficialExam(ownerId, ymd())]);
  const header = <PageHeader title="Hazırlık" sub="Öğrencilerin bu dönemki derslerinde son dönem denemesi puanı" />;
  if (!data.scope) {
    return (
      <>
        {header}
        <Empty>Bu dönemin dersleri henüz aktarılmadı. <Link href="/kurum/ogrenciler/donem-dersleri" className="underline">Dönemlik ders aktarımı</Link></Empty>
      </>
    );
  }
  const { scope, thresholds, totals } = data;
  const view = sp.view === "dersler" ? "dersler" : "ogrenciler";
  const subjectId = data.subjects.some((s) => s.id === sp.ders) ? sp.ders : undefined;
  const status = isReadinessStatus(sp.durum) ? sp.durum : undefined;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  // Dönem yalnızca istenip bulunduysa adreste taşınır; yoksa her bağlantı şu anki dönemi açar
  const base = { donem: sp.donem === `${scope.academicYearId}:${scope.term}` ? sp.donem : "" };
  const href = (params: Record<string, string | undefined>) => {
    const search = new URLSearchParams(Object.entries({ ...base, ...params }).filter((entry): entry is [string, string] => !!entry[1]));
    return `/kurum/hazirlik${search.size ? `?${search}` : ""}`;
  };
  const pairs = READINESS_STATUSES.reduce((sum, s) => sum + totals[s], 0);
  const percent = (n: number) => (pairs ? `%${Math.round((n * 100) / pairs)}` : "");
  const students = filterReadinessStudents(data.students, { subjectId, status, q });
  const subjects = [...data.subjects].sort((a, b) => b.counts.notReady - a.counts.notReady || b.counts.borderline - a.counts.borderline || a.name.localeCompare(b.name, "tr"));
  const untestedAll = totals.untested === pairs;
  const summary = [
    subjectId ? data.subjects.find((s) => s.id === subjectId)?.name : "Tüm dersler",
    status ? READINESS_LABELS[status] : "Tüm durumlar",
    ...(q ? [`“${q}”`] : []),
  ].join(" · ");

  return (
    <div>
      <PageHeader
        title="Hazırlık"
        sub={`${schoolYearLabel(scope.year)} · ${scope.term}. dönem · ${data.students.length} öğrenci, ${data.subjects.length} ders`}
      />

      {officialExam && (
        <p className="mb-4 text-sm text-lead">
          <b className="text-graphite">{officialExam.title}</b>: {fmtDay(officialExam.startDate, { day: "numeric", month: "long", weekday: "long" })}
          {" · "}<b className="text-graphite">{officialExam.days > 1 ? `${daysLeftLabel(officialExam.days)} kaldı` : daysLeftLabel(officialExam.days)}</b>
        </p>
      )}

      {data.scopes.length > 1 && (
        <form action="/kurum/hazirlik" className="mb-4 flex flex-wrap items-end gap-2">
          <label className="label">Kayıt dönemi
            <select name="donem" className="input mt-1" defaultValue={`${scope.academicYearId}:${scope.term}`}>
              {data.scopes.map((s) => <option key={s.key} value={s.key}>{schoolYearLabel(s.year)} · {s.term}. dönem</option>)}
            </select>
          </label>
          <button className="btn-secondary">Göster</button>
        </form>
      )}

      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {READINESS_STATUSES.map((s) => (
          <Kpi key={s} label={READINESS_LABELS[s]} value={totals[s]} hint={`öğrenci–ders, ${percent(totals[s])}`} />
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-lead">
        <span className={`rounded px-1.5 py-0.5 text-xs ring-1 ${READINESS_TONES.ready}`}>{thresholds.ready} ve üstü hazır</span>
        <span className={`rounded px-1.5 py-0.5 text-xs ring-1 ${READINESS_TONES.borderline}`}>{thresholds.pass}–{thresholds.ready - 1} sınırda</span>
        <span className={`rounded px-1.5 py-0.5 text-xs ring-1 ${READINESS_TONES.notReady}`}>{thresholds.pass} altı hazır değil</span>
        <span>Puan, dersin girdiği son dönem denemesinden; ok önceki denemeye göre değişimi gösterir.</span>
        {user.manager && (
          <details className="basis-full">
            <summary className="cursor-pointer text-graphite underline decoration-ink/30 underline-offset-4">Eşikleri değiştir</summary>
            <div className="mt-3"><ReadinessThresholdsForm initial={thresholds} /></div>
          </details>
        )}
      </div>

      {untestedAll && (
        <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Bu dönemde sonucu girilmiş dönem denemesi yok. <Link href="/kurum/denemeler" className="underline">Dönem denemeleri</Link>
        </p>
      )}

      <Tabs active={view} tabs={[
        { key: "ogrenciler", label: "Öğrenciler", href: href({ ders: subjectId, durum: status, q }) },
        { key: "dersler", label: "Dersler", href: href({ view: "dersler" }) },
      ]} />

      {view === "ogrenciler" ? (
        <div className="space-y-3">
          <FilterPanel summary={summary}>
            <form action="/kurum/hazirlik" className="card flex flex-wrap items-end gap-3 p-4">
              {base.donem && <input type="hidden" name="donem" value={base.donem} />}
              <label className="grid gap-1 text-sm">Ders
                <select name="ders" className="input" defaultValue={subjectId ?? ""}>
                  <option value="">Tüm dersler</option>
                  {[...data.subjects].sort((a, b) => a.name.localeCompare(b.name, "tr")).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-sm">Durum
                <select name="durum" className="input" defaultValue={status ?? ""}>
                  <option value="">Tüm durumlar</option>
                  {READINESS_STATUSES.map((s) => <option key={s} value={s}>{READINESS_LABELS[s]}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-sm">Öğrenci
                <input name="q" className="input" defaultValue={q} placeholder="Ad ya da numara" />
              </label>
              <button className="btn-primary">Süz</button>
              {(subjectId || status || q) && <Link href={href({})} className="btn-secondary">Temizle</Link>}
            </form>
          </FilterPanel>
          {students.length ? (
            <div className="overflow-x-auto rounded-lg ring-1 ring-rule">
              <table className="w-full text-sm">
                <thead className="bg-mist">
                  <tr><th className={th}>Öğrenci</th><th className={`${th} text-right`}>Hazır</th><th className={th}>Dersler (en zayıftan)</th></tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {students.map((s) => {
                    const courses = subjectId ? [...s.courses].sort((a, b) => Number(b.subjectId === subjectId) - Number(a.subjectId === subjectId)) : s.courses;
                    return (
                      <tr key={s.id} className="align-top">
                        <td className={`${td} whitespace-nowrap`}>
                          <Link href={`/kurum/ogrenciler/${s.id}`} className="font-medium hover:underline">{s.name}</Link>
                          <span className="block text-xs text-lead">{s.studentNo}</span>
                        </td>
                        <td className={`${td} num text-right whitespace-nowrap`}>{s.counts.ready} / {s.courses.length}</td>
                        <td className={td}>
                          <div className="flex flex-wrap gap-1">
                            {courses.map((c) => <ReadinessChip key={c.subjectId} name={c.name} status={c.status} score={c.score} previous={c.previous} exam={c.exam} />)}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <Empty>Süzgece uyan öğrenci yok.</Empty>}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg ring-1 ring-rule">
          <table className="w-full text-sm">
            <thead className="bg-mist">
              <tr>
                <th className={th}>Ders</th><th className={`${th} text-right`}>Kredi</th><th className={`${th} text-right`}>Öğrenci</th>
                {READINESS_STATUSES.map((s) => <th key={s} className={`${th} text-right`}>{READINESS_LABELS[s]}</th>)}
                <th className={`${th} text-right`}>Ortalama</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {subjects.map((s) => (
                <tr key={s.id}>
                  <td className={td}>
                    <Link href={href({ ders: s.id })} className="font-medium hover:underline">{s.name}</Link>
                    {s.code && <span className="ml-2 text-xs text-lead">{s.code}</span>}
                  </td>
                  <td className={`${td} num text-right`}>{s.credit ?? "—"}</td>
                  <td className={`${td} num text-right`}>{s.students}</td>
                  {READINESS_STATUSES.map((st) => (
                    <td key={st} className={`${td} num text-right`}>
                      {s.counts[st] ? <Link href={href({ ders: s.id, durum: st })} className="hover:underline">{s.counts[st]}</Link> : <span className="text-lead">0</span>}
                    </td>
                  ))}
                  <td className={`${td} num text-right`}>{s.average ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
