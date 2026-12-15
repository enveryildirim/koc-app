import Link from "next/link";
import { periodExamPreparationEnabled, requireOwner } from "@/modules/identity/server";
import { listAcademicYears } from "@/modules/enrollment/server";
import AcademicYearLinks from "@/modules/enrollment/ui/AcademicYearLinks";
import { listExams, listPeriodExamDrafts } from "@/modules/exams/server";
import PeriodExamDrafts from "@/modules/exams/ui/PeriodExamDrafts";
import { fmtDateTime } from "@/shared/date";
import { EXAM_TYPES, fmtDate, fmtNet, totalQuestions } from "@/modules/exams";
import { Empty, PageHeader, th, td } from "@/shared/ui/kurum";
import FirstUse from "@/shared/ui/FirstUse";
import { listCourses } from "@/modules/schedule/server";

export const dynamic = "force-dynamic";

const STATUSES = [
  { key: "", label: "Tümü" },
  { key: "draft", label: "Taslak" },
  { key: "pending", label: "Sonuç bekleniyor" },
  { key: "graded", label: "Puanlandı" },
  { key: "archived", label: "Arşiv" },
];

type Listed = Awaited<ReturnType<typeof listExams>>[number];

/** Liste durumu: kişisel denemede bütün kitapçıkların sonucu gelince "Puanlandı"; ortak denemede ilk sonuçla. */
function examStatus(e: Listed) {
  if (e.personalization?.archived) return "archived";
  if (e.purpose === "WORKSHEET") return "worksheet";
  if (e.personalization) return e.personalization.booklets > 0 && e.personalization.results >= e.personalization.booklets ? "graded" : "pending";
  return e.resultCount > 0 ? "graded" : "pending";
}

export default async function Page({ searchParams }: { searchParams: Promise<{ year?: string; q?: string; status?: string }> }) {
  const ownerId = await requireOwner();
  const [{ year, q: rawQuery, status: askedStatus }, years] = await Promise.all([searchParams, listAcademicYears(ownerId)]);
  const selected = year === "all" ? null : years.find((y) => y.id === year) ?? years.find((y) => y.active);
  const [allExams, courses, drafts, periodPreparation] = await Promise.all([
    listExams(ownerId, "desc", selected),
    listCourses(ownerId, { academicYearId: selected?.id }),
    listPeriodExamDrafts(ownerId),
    periodExamPreparationEnabled(ownerId),
  ]);
  const query = typeof rawQuery === "string" ? rawQuery.trim().slice(0, 100) : "";
  const needle = query.toLocaleLowerCase("tr");
  const hasArchive = allExams.some((e) => e.personalization?.archived);
  const statuses = STATUSES.filter(({ key }) => (key !== "draft" || drafts.length > 0 || periodPreparation) && (key !== "archived" || hasArchive));
  const status = statuses.find(({ key }) => key === askedStatus)?.key ?? "";
  const exams = status === "draft" ? [] : allExams.filter((e) =>
    (status ? examStatus(e) === status : examStatus(e) !== "archived") && (!needle || e.name.toLocaleLowerCase("tr").includes(needle)));
  const yearLabel = new Map(years.map((y) => [y.id, `${y.year}–${y.year + 1}`]));
  const draftRows = status && status !== "draft" ? [] : drafts
    .filter(({ data }) => !needle || data.name.toLocaleLowerCase("tr").includes(needle))
    .map(({ id, revision, data, updatedAt }) => ({
      id, revision, name: data.name || "Adsız taslak",
      period: `${yearLabel.get(data.academicYearId) ?? "Eğitim yılı"} · ${data.term}. kayıt dönemi`,
      courses: data.sets.length, students: data.studentIds.length,
      questions: data.sets.reduce((sum, set) => sum + set.items.length, 0),
      updated: fmtDateTime(updatedAt, { dateStyle: "short", timeStyle: "short" }),
    }));
  const filtered = !!needle || !!status;
  const href = (params: { status?: string; q?: string }) => {
    const next = new URLSearchParams({ year: selected?.id ?? "all" });
    const nextStatus = params.status ?? status;
    const nextQuery = params.q ?? query;
    if (nextStatus) next.set("status", nextStatus);
    if (nextQuery) next.set("q", nextQuery);
    return `?${next}`;
  };
  // Hiç deneme yoksa (bütün yıllarda) ilk kullanım ekranı; seçili yılda yoksa kısa not
  const firstTime = allExams.length === 0 && drafts.length === 0 && (!selected || (await listExams(ownerId, "desc", null)).length === 0);
  // Birleştirilmiş karne aynı türde sonucu girilmiş en az iki deneme varsa gösterilir.
  const withResults = allExams.filter((e) => !e.targetStudentId && !e.personalization && e.resultCount > 0).map((e) => e.type);
  const combinedType = withResults.find((t) => withResults.filter((x) => x === t).length >= 2);
  const courseLabel = new Map(courses.map((c) => [c.id, `${c.classroomName} · ${c.name}`]));
  return (
    <>
      <PageHeader
        title="Denemeler"
        actions={<Link id="yeni-deneme" href="/kurum/denemeler/yeni" className="btn-primary scroll-mt-16">Yeni deneme</Link>}
      />
      <AcademicYearLinks years={years} selected={selected?.id} href={(id) => `?${new URLSearchParams({ year: id, ...(status ? { status } : {}), ...(query ? { q: query } : {}) })}`} all />
      {!firstTime && <div className="no-print mb-3 flex flex-wrap items-center gap-2">
        <nav className="flex flex-wrap gap-1" aria-label="Deneme durumu">
          {statuses.map(({ key, label }) => <Link key={key} href={href({ status: key })} aria-current={status === key ? "true" : undefined}
            className={status === key ? "btn-primary px-3 py-1.5 text-xs" : "btn-secondary px-3 py-1.5 text-xs"}>{label}</Link>)}
        </nav>
        <form className="flex gap-2 sm:ml-auto" role="search">
          <input type="hidden" name="year" value={selected?.id ?? "all"} />
          {status && <input type="hidden" name="status" value={status} />}
          <input name="q" defaultValue={query} maxLength={100} placeholder="Deneme adı ara" aria-label="Deneme adı ara" className="input w-48 py-1.5 text-sm" />
          <button className="btn-secondary px-3 py-1.5 text-xs">Ara</button>
        </form>
      </div>}
      {!firstTime && <div className="mb-3"><PeriodExamDrafts drafts={draftRows} /></div>}
      {exams.length === 0 ? (
        status === "draft" ? (draftRows.length ? null : <Empty>Kayıtlı taslak yok.</Empty>) : filtered ? (
          <Empty>Bu süzgece uyan deneme yok. <Link href={href({ status: "", q: "" })} className="underline">Süzgeci temizle</Link></Empty>
        ) : firstTime ? (
          <FirstUse
            title="Denemelerle başlayın"
            steps={[
              "Elinizdeki denemeyi kaydedip cevap anahtarını girin ya da soru havuzundan deneme hazırlayın (kitapçık ve anahtar hazır gelir).",
              "Sonuçları optik okuyucu dosyasından yükleyin.",
              "Öğrenci karnelerini ve konu analizini inceleyin.",
            ]}
            actions={<Link href="/kurum/denemeler/yeni" className="btn-primary">İlk denemeyi ekle</Link>}
          >
            Deneme sonuçlarından öğrenci karnesi, sınıf ve konu analizi, veli raporu oluşur.
          </FirstUse>
        ) : (
          <Empty>Bu eğitim yılında deneme yok.</Empty>
        )
      ) : (
        <div className="min-w-0 space-y-2">
          {combinedType && (
            <p className="text-right text-sm">
              <Link href={`/kurum/analiz?tab=combined&type=${combinedType}&year=${selected?.id ?? "all"}`} className="text-lead hover:text-graphite">Denemeleri birlikte değerlendir →</Link>
            </p>
          )}
          {/* Telefonda kart: sınav adı ve ortalama net önde; tür, tarih, katılım ve anahtar durumu altında. */}
          <ul className="card divide-y divide-rule/70 sm:hidden">
            {exams.map((e) => {
              const keyed = e.secs.every((s) => s.keyA.length === s.count);
              return (
                <li key={e.id}>
                  <Link href={`/kurum/denemeler/${e.id}`} className="block px-3.5 py-2.5 active:bg-paper">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-medium">{e.name}</span>
                      <span className="num shrink-0 font-semibold">{e.avgNet === null ? "—" : fmtNet(e.avgNet)}<span className="ml-1 text-xs font-normal text-lead">net</span></span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-lead">
                      <span className="badge badge-plain bg-mist text-graphite">{e.personalization ? "Kişisel kitapçık" : e.targetStudentId ? "Özel deneme" : EXAM_TYPES[e.type]?.label ?? e.type}</span>
                      <span>{fmtDate(e.date)}</span>
                      <span>{e.personalization ? `${e.personalization.results}/${e.personalization.booklets} sonuç` : `${e.resultCount} katılım`}</span>
                      {e.personalization?.archived && <span className="badge badge-plain bg-mist text-lead">Arşivde</span>}
                      {keyed ? <span className="badge bg-emerald-50 text-emerald-700">Anahtar hazır</span> : <span className="badge bg-amber-50 text-amber-700">Anahtar eksik</span>}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="card hidden overflow-x-auto sm:block">
            <table className="w-full text-sm">
              <thead className="bg-paper">
                <tr>
                  <th className={th}>Sınav</th>
                  <th className={th}>Tür</th>
                  <th className={th}>Tarih</th>
                  <th className={`${th} text-right`}>Katılım</th>
                  <th className={`${th} text-right`}>Ort. net</th>
                  <th className={th}>Anahtar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/70">
                {exams.map((e) => {
                  const secs = e.secs;
                  const total = totalQuestions(secs);
                  const keyed = secs.every((s) => s.keyA.length === s.count);
                  return (
                    <tr key={e.id} className="hover:bg-paper">
                      <td className={td}>
                        <Link href={`/kurum/denemeler/${e.id}`} className="font-medium hover:text-brand-600">{e.name}</Link>
                        {e.courseId && courseLabel.get(e.courseId) && <span className="block text-[12.5px] text-lead">{courseLabel.get(e.courseId)}</span>}
                      </td>
                      <td className={td}>
                        {e.purpose === "WORKSHEET" ? (
                          <span className="badge badge-plain bg-sky-50 text-sky-800">Çalışma kağıdı</span>
                        ) : (
                          <span className="badge badge-plain bg-mist text-graphite">{e.personalization ? "Kişisel kitapçık" : e.targetStudentId ? "Özel deneme" : EXAM_TYPES[e.type]?.label ?? e.type}</span>
                        )}
                        {!e.personalization && <span className="ml-1 text-xs text-lead">{total} soru</span>}
                      </td>
                      <td className={`${td} text-lead`}>{fmtDate(e.date)}</td>
                      <td className={`${td} text-right tabular-nums`}>
                        {e.personalization ? <>
                          {e.personalization.results}/{e.personalization.booklets} sonuç
                          {e.personalization.booklets > e.personalization.results && <span className="block text-[12.5px] text-lead">{e.personalization.booklets - e.personalization.results} sonuç bekleniyor</span>}
                          {e.personalization.archived && <span className="block text-[12.5px] text-lead">Arşivde</span>}
                        </> : e.resultCount}
                      </td>
                      <td className={`${td} text-right font-semibold tabular-nums`}>{e.avgNet === null ? "—" : fmtNet(e.avgNet)}</td>
                      <td className={td}>
                        {e.purpose === "WORKSHEET" ? <span className="text-[12.5px] text-lead">puanlanmaz</span> : keyed ? <span className="badge bg-emerald-50 text-emerald-700">Hazır</span> : <span className="badge bg-amber-50 text-amber-700">Eksik</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
