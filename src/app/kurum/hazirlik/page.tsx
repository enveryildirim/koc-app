import Link from "next/link";
import { hasCapability, requireUser } from "@/modules/identity/server";
import { daysLeftLabel, schoolYearLabel } from "@/modules/planning";
import { nextOfficialExam } from "@/modules/planning/server";
import { fmtDay, ymd } from "@/shared/date";
import { filterReadinessStudents, isReadinessStatus, officialComparison, READINESS_LABELS, READINESS_STATUSES } from "@/modules/reporting";
import { OFFICIAL_OUTCOME_LABELS, OFFICIAL_OUTCOMES, OFFICIAL_PASS_SCORE } from "@/modules/enrollment";
import { creditOverview, graduationSettings, questionCoverage, readinessOverview } from "@/modules/reporting/server";
import GraduationSettingsForm from "@/modules/reporting/ui/credits/GraduationSettingsForm";
import ExportButton from "@/shared/ui/ExportButton";
import { READINESS_TONES, ReadinessChip } from "@/modules/reporting/ui/readiness/ReadinessChip";
import ReadinessThresholdsForm from "@/modules/reporting/ui/readiness/ReadinessThresholdsForm";
import FilterPanel from "@/shared/ui/FilterPanel";
import { Empty, Kpi, PageHeader, Tabs, td, th } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

type SP = Promise<{ donem?: string; view?: string; ders?: string; durum?: string; q?: string; settings?: string }>;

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
  const [data, officialExam, aolSync] = await Promise.all([
    readinessOverview(ownerId, sp.donem), nextOfficialExam(ownerId, ymd()), hasCapability(ownerId, "aolSync"),
  ]);
  const header = <PageHeader title="Hazırlık" sub="Öğrencilerin bu dönemki derslerinde son dönem denemesi puanı" />;
  if (!data.scope) {
    return (
      <>
        {header}
        <Empty>Bu dönemin dersleri henüz aktarılmadı. <Link href="/kurum/ogrenciler/donem-dersleri" className="underline">Dönemlik ders aktarımı</Link></Empty>
        {/* İlk aktarım kaydedilmeden de mezuniyet kredisi düzeltilebilsin (AÖL aktarımındaki uyarının bağlantısı) */}
        {user.manager && sp.view === "kredi" && (
          <section className="mt-4 text-sm" aria-labelledby="mezuniyet-ayarlari">
            <h2 id="mezuniyet-ayarlari" className="mb-3 font-semibold">Mezuniyet ayarları</h2>
            <GraduationSettingsForm initial={await graduationSettings(ownerId)} />
          </section>
        )}
      </>
    );
  }
  const { scope, thresholds, totals } = data;
  const view = sp.view === "dersler" || sp.view === "sorular" || sp.view === "sonuclar" || sp.view === "kredi" ? sp.view : "ogrenciler";
  const [credits, coverage] = await Promise.all([
    view === "kredi" ? creditOverview(ownerId) : null,
    view === "sorular" ? questionCoverage(ownerId, scope) : null,
  ]);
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
  const comparison = officialComparison(data.students);
  const passRate = (c: { passed: number; failed: number }) => (c.passed + c.failed ? `%${Math.round((c.passed * 100) / (c.passed + c.failed))}` : "—");
  // AÖL aktarımı açık birimde puanlar tek yerden, AÖL'den alınır; Excel yolu gösterilmez
  const importHref = aolSync ? "/kurum/ogrenciler/aol-aktarimi" : `/kurum/hazirlik/resmi-sonuclar?donem=${encodeURIComponent(`${scope.academicYearId}:${scope.term}`)}`;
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
        { key: "sorular", label: "Soru kapsamı", href: href({ view: "sorular" }) },
        { key: "sonuclar", label: "Resmî sonuçlar", href: href({ view: "sonuclar" }) },
        { key: "kredi", label: "Kredi", href: href({ view: "kredi" }) },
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
      ) : view === "dersler" ? (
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
      ) : coverage ? (
        <div className="space-y-2">
          <p className="text-sm text-lead">
            Bu dönem alınan her ders için soru havuzunda sınavda kullanılabilir soru sayısı. Hiç sorusu olmayan dersten dönem denemesi kitapçığı hazırlanamaz.
          </p>
          <div className="overflow-x-auto rounded-lg ring-1 ring-rule">
            <table className="w-full text-sm">
              <thead className="bg-mist">
                <tr>
                  <th className={th}>Ders</th><th className={`${th} text-right`}>Öğrenci</th>
                  <th className={`${th} text-right`}>Kullanılabilir soru</th><th className={`${th} text-right`}>Onay bekleyen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {coverage.map((c) => (
                  <tr key={c.id}>
                    <td className={td}>
                      <Link href={`/kurum/soru-havuzu?subject=${encodeURIComponent(c.name)}`} className="font-medium hover:underline">{c.name}</Link>
                      {c.code && <span className="ml-2 text-xs text-lead">{c.code}</span>}
                    </td>
                    <td className={`${td} num text-right`}>{c.students}</td>
                    <td className={`${td} num text-right ${c.usable ? "" : "font-semibold text-red-700"}`}>{c.usable || "Soru yok"}</td>
                    <td className={`${td} num text-right`}>{c.pending || <span className="text-lead">0</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : credits ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-lead">
              Toplam = önceki kredi + resmî sınavda geçilen derslerin kredisi. Mezuniyet {credits.settings.required} kredi; öneride dönem sınırı {credits.settings.termMax} kredi.
            </p>
            <div className="flex flex-wrap gap-2">
              <ExportButton fileName="kredi-durumu" headers={["Öğrenci No", "Ad Soyad", "Önceki", "Bizde", "Toplam", "Kalan", "Bu dönem kredi", "Kalınan ders", "Önerilen kredi"]}
                rows={credits.students.map(({ studentNo, name, summary: c }) => [studentNo, name, c.prior ?? "", c.earnedHere, c.total, c.remaining, c.inProgressCredit, c.failed.length, c.suggestedCredit])} />
              {user.manager && <Link href="/kurum/hazirlik/onceki-krediler" className="btn-secondary">Önceki kredileri aktar</Link>}
            </div>
          </div>
          {user.manager && (
            <details className="text-sm" open={sp.settings === "1"}>
              <summary className="cursor-pointer text-graphite underline decoration-ink/30 underline-offset-4">Mezuniyet ayarları</summary>
              <div className="mt-3"><GraduationSettingsForm initial={credits.settings} /></div>
            </details>
          )}
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <Kpi label="Önceki kredisi girilmemiş" value={credits.students.filter((s) => s.summary.prior === null).length} hint="öğrenci; kalan kredi eksik hesaplanır" />
            <Kpi label="Bu dönem geçerse mezun" value={credits.students.filter((s) => s.summary.remainingAfterCurrent === 0).length} hint="öğrenci" />
            <Kpi label="Kalınan dersi olan" value={credits.students.filter((s) => s.summary.failed.length > 0).length} hint={`öğrenci, ${credits.students.reduce((n, s) => n + s.summary.failed.length, 0)} ders`} />
            <Kpi label="Ortalama kalan" value={credits.students.length ? Math.round(credits.students.reduce((n, s) => n + s.summary.remaining, 0) / credits.students.length) : "—"} hint="kredi" />
          </div>
          <div className="overflow-x-auto rounded-lg ring-1 ring-rule">
            <table className="w-full text-sm">
              <thead className="bg-mist">
                <tr>
                  <th className={th}>Öğrenci</th>
                  {["Önceki", "Bizde", "Toplam", "Kalan", "Bu dönem", "Kalınan", "Öneri"].map((h) => <th key={h} className={`${th} text-right`}>{h}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {[...credits.students].sort((a, b) => a.summary.remaining - b.summary.remaining || a.name.localeCompare(b.name, "tr")).map(({ id, name, studentNo, summary: c }) => (
                  <tr key={id}>
                    <td className={td}>
                      <Link href={`/kurum/ogrenciler/${id}#kredi`} className="font-medium hover:underline">{name}</Link>
                      <span className="block text-xs text-lead">{studentNo}</span>
                    </td>
                    <td className={`${td} num text-right`}>{c.prior ?? <span className="text-amber-800">—</span>}</td>
                    <td className={`${td} num text-right`}>{c.earnedHere}</td>
                    <td className={`${td} num text-right font-semibold`}>{c.total}</td>
                    <td className={`${td} num text-right`}>{c.remaining}</td>
                    <td className={`${td} num text-right`} title={`${c.inProgress.length} ders`}>{c.inProgressCredit}</td>
                    <td className={`${td} num text-right`}>{c.failed.length || <span className="text-lead">0</span>}</td>
                    <td className={`${td} num text-right`} title={c.suggested.map((x) => x.code).join(", ")}>{c.suggested.length ? `${c.suggested.length} ders, ${c.suggestedCredit} kr.` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : comparison.entered === 0 ? (
        <Empty>
          Bu dönem için resmî sınav sonucu girilmedi.{" "}
          {user.manager && (aolSync
            ? <>Sonuçlar açıklanınca <Link href={importHref} className="underline">puanları AÖL&apos;den çekin</Link>.</>
            : <><Link href={importHref} className="underline">Excel ile sonuç aktarın</Link> ya da öğrenci kartındaki “Dönemlik dersler” tablosundan tek tek girin.</>)}
        </Empty>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-lead">
              {comparison.entered} / {pairs} öğrenci–ders için sonuç girildi. Geçme puanı {OFFICIAL_PASS_SCORE}; geçme oranı sınava girenler üzerinden.
            </p>
            {user.manager && <Link href={importHref} className="btn-secondary">{aolSync ? "Puanları AÖL'den çek" : "Excel ile sonuç aktar"}</Link>}
          </div>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <Kpi label="Geçme oranı" value={passRate(comparison.totals)} hint={`${comparison.totals.passed} geçti, ${comparison.totals.failed} kaldı`} />
            <Kpi label="Girmedi" value={comparison.totals.absent} hint="öğrenci–ders" />
            <Kpi label="Hazır olup geçen" value={passRate(comparison.matrix.ready)} hint="denemede hazır görünenler" />
            <Kpi label="Hazır değilken geçen" value={passRate(comparison.matrix.notReady)} hint="denemede hazır olmayanlar" />
          </div>

          <section aria-labelledby="karsilastirma">
            <h2 id="karsilastirma" className="mb-2 font-semibold">Deneme durumu ve resmî sonuç</h2>
            <div className="overflow-x-auto rounded-lg ring-1 ring-rule">
              <table className="w-full text-sm">
                <thead className="bg-mist">
                  <tr>
                    <th className={th}>Son deneme</th>
                    {OFFICIAL_OUTCOMES.map((o) => <th key={o} className={`${th} text-right`}>{OFFICIAL_OUTCOME_LABELS[o]}</th>)}
                    <th className={`${th} text-right`}>Geçme oranı</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {READINESS_STATUSES.map((st) => (
                    <tr key={st}>
                      <td className={td}><span className={`inline-block rounded px-1.5 py-0.5 text-xs font-medium ring-1 ${READINESS_TONES[st]}`}>{READINESS_LABELS[st]}</span></td>
                      {OFFICIAL_OUTCOMES.map((o) => <td key={o} className={`${td} num text-right`}>{comparison.matrix[st][o] || <span className="text-lead">0</span>}</td>)}
                      <td className={`${td} num text-right font-semibold`}>{passRate(comparison.matrix[st])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-labelledby="ders-sonuclari">
            <h2 id="ders-sonuclari" className="mb-2 font-semibold">Derslere göre</h2>
            <div className="overflow-x-auto rounded-lg ring-1 ring-rule">
              <table className="w-full text-sm">
                <thead className="bg-mist">
                  <tr>
                    <th className={th}>Ders</th>
                    {OFFICIAL_OUTCOMES.map((o) => <th key={o} className={`${th} text-right`}>{OFFICIAL_OUTCOME_LABELS[o]}</th>)}
                    <th className={`${th} text-right`}>Geçme oranı</th>
                    <th className={`${th} text-right`} title="Sınava girenlerin resmî puan ortalaması">Resmî ort.</th>
                    <th className={`${th} text-right`} title="Sınava girip denemesi olanların son deneme ortalaması">Deneme ort.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {[...data.subjects].sort((a, b) => a.name.localeCompare(b.name, "tr")).map((s) => {
                    const r = comparison.subjects.get(s.id);
                    if (!r) return null;
                    return (
                      <tr key={s.id}>
                        <td className={td}>
                          <Link href={href({ ders: s.id })} className="font-medium hover:underline">{s.name}</Link>
                          {s.code && <span className="ml-2 text-xs text-lead">{s.code}</span>}
                        </td>
                        {OFFICIAL_OUTCOMES.map((o) => <td key={o} className={`${td} num text-right`}>{r.counts[o] || <span className="text-lead">0</span>}</td>)}
                        <td className={`${td} num text-right`}>{passRate(r.counts)}</td>
                        <td className={`${td} num text-right`}>{r.official ?? "—"}</td>
                        <td className={`${td} num text-right`}>{r.exam ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
