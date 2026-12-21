import Link from "next/link";
import { schoolYearLabel } from "@/modules/planning";
import { fmtDay, ymd } from "@/shared/date";
import type { periodFlow } from "../internal/period-flow";
import type { ReadinessStatus } from "../readiness";

type Flow = Awaited<ReturnType<typeof periodFlow>>;
type Tone = "done" | "attention" | "todo";
type Step = { title: string; tone: Tone; lines: string[]; action: { href: string; label: string } };

const percent = (n: number, total: number) => (total ? `%${Math.round((n * 100) / total)}` : "—");

/**
 * Açık lise dönem akışı (Özet'in üstünde): dersler → soru setleri → dönem denemeleri → hazırlık → resmî sonuç.
 * Her adım durumunu ve sıradaki işin bağlantısını gösterir; tamamlanmamış ilk adım vurgulanır.
 */
export default function PeriodFlow({ flow, readiness, aolSync }: {
  flow: Flow; readiness: Record<ReadinessStatus, number> | null; aolSync: boolean;
}) {
  const { scope, logins, courses, questions, exams, official } = flow;
  const loginLines = logins ? [
    ...(logins.students - logins.withLogin > 0 ? [`${logins.students - logins.withLogin} öğrencinin AÖL bilgisi yok`] : []),
    ...(logins.failed > 0 ? [`${logins.failed} öğrencide son aktarım başarısız`] : []),
    ...(logins.lastSyncAt ? [`Son aktarım ${fmtDay(ymd(logins.lastSyncAt), { day: "numeric", month: "long" })}`] : []),
  ] : [];
  const tested = readiness ? readiness.ready + readiness.borderline + readiness.notReady : 0;
  const steps: Step[] = [
    {
      title: "Dersler",
      tone: !courses?.students ? "todo" : loginLines.length && logins && (logins.students > logins.withLogin || logins.failed > 0) ? "attention" : "done",
      lines: [courses?.students ? `${courses.students} öğrenci, ${courses.pairs} ders kaydı` : "Bu dönemin dersleri alınmadı", ...loginLines],
      action: aolSync ? { href: "/kurum/ogrenciler/aol-aktarimi", label: courses?.students ? "Dersleri AÖL'den güncelle" : "Dersleri AÖL'den çek" }
        : { href: "/kurum/ogrenciler/donem-dersleri", label: "Dersleri aktar" },
    },
    {
      title: "Soru setleri",
      tone: !questions?.subjects ? "todo" : questions.missing ? "attention" : "done",
      lines: !questions?.subjects ? ["Dersler alınınca görünür"] : [
        questions.missing ? `${questions.subjects} dersin ${questions.missing} tanesinde hiç soru yok` : `${questions.subjects} dersin hepsinde soru var`,
        ...(questions.pending ? [`${questions.pending} soru onay bekliyor`] : []),
      ],
      action: { href: "/kurum/hazirlik?view=sorular", label: "Soru kapsamı" },
    },
    {
      title: "Dönem denemeleri",
      tone: !exams?.exams ? "todo" : exams.withResults ? "done" : "attention",
      lines: [
        exams?.exams ? `${exams.exams} deneme, ${exams.withResults} tanesinin sonucu girildi` : "Bu dönem deneme yok",
        ...(exams?.drafts ? [`${exams.drafts} taslak`] : []),
      ],
      action: exams?.exams && !exams.withResults ? { href: "/kurum/denemeler", label: "Sonuçları girin" } : { href: "/kurum/denemeler/kisisel", label: "Yeni dönem denemesi" },
    },
    {
      title: "Hazırlık",
      tone: tested ? "done" : "todo",
      lines: readiness && tested ? [`${readiness.ready} hazır, ${readiness.borderline} sınırda, ${readiness.notReady} hazır değil`, ...(readiness.untested ? [`${readiness.untested} ders denenmedi`] : [])]
        : ["Deneme sonuçları girilince görünür"],
      action: { href: "/kurum/hazirlik", label: "Hazırlık" },
    },
    {
      title: "Resmî sonuç",
      tone: official?.entered ? "done" : "todo",
      lines: official?.entered ? [
        `${official.scored} puan, geçme ${percent(official.passed, official.scored)}`,
        ...(official.absent ? [`${official.absent} derse girmedi`] : []),
      ] : ["Resmî sınavdan sonra"],
      action: aolSync ? { href: "/kurum/ogrenciler/aol-aktarimi", label: "Puanları AÖL'den çek" }
        : { href: "/kurum/hazirlik/resmi-sonuclar", label: "Resmî sonuçları gir" },
    },
  ];
  const next = steps.findIndex((s) => s.tone !== "done");
  return (
    <section className="card mb-5 px-4 py-3" aria-labelledby="donem-akisi-baslik">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="donem-akisi-baslik" className="card-title">
          Dönem akışı{scope && <span className="num font-normal text-lead"> · {schoolYearLabel(scope.year)}, {scope.term}. dönem</span>}
        </h2>
        <span className="text-xs text-lead">Dönem başında dersleri alın, denemeleri yapın, sınavdan sonra puanları alın.</span>
      </div>
      <ol className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {steps.map((s, i) => (
          <li key={s.title} aria-current={i === next ? "step" : undefined}
            className={`flex flex-col gap-1 rounded-lg p-3 ring-1 ${i === next ? "ring-graphite" : "ring-rule"}`}>
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className={`num inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                s.tone === "done" ? "bg-emerald-600 text-white" : s.tone === "attention" ? "bg-amber-500 text-white" : i === next ? "bg-graphite text-surface" : "text-lead ring-1 ring-rule"
              }`}>{s.tone === "done" ? "✓" : s.tone === "attention" ? "!" : i + 1}</span>
              <h3 className="text-sm font-semibold">{s.title}</h3>
            </div>
            <ul className="flex-1 space-y-0.5 text-[13px] text-lead">
              {s.lines.map((line) => <li key={line}>{line}</li>)}
            </ul>
            <Link href={s.action.href} className={`mt-1 self-start text-sm ${i === next ? "btn-primary" : "text-brand-600 hover:underline"}`}>{s.action.label}</Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
