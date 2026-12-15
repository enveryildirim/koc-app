import { formatOfficialScore } from "@/modules/enrollment";
import PriorCreditInput from "@/modules/enrollment/ui/PriorCreditInput";
import { Kpi } from "@/shared/ui/kurum";
import type { CreditCourse, CreditSummary, GraduationSettings } from "../../credits";

const courseLine = (c: CreditCourse) => `${c.code} · ${c.name}${c.credit === null ? "" : ` · ${c.credit} kredi`}`;

/** Öğrenci kartında "Kredi ve mezuniyet": önceki kredi, bizde kazanılan, kalan ve sonraki dönem için ders önerisi. */
export default function StudentCreditCard({ studentId, summary, settings, editable }: {
  studentId: string; summary: CreditSummary; settings: GraduationSettings; editable: boolean;
}) {
  return (
    <section id="kredi" className="space-y-3">
      <h2 className="text-lg font-semibold">Kredi ve mezuniyet</h2>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Kpi label="Toplam kredi" value={`${summary.total} / ${summary.required}`} hint={`Önceki ${summary.prior ?? "girilmedi"} + bizde ${summary.earnedHere}`} />
        <Kpi label="Mezuniyete kalan" value={summary.remaining} hint={summary.inProgress.length ? `Bu dönemki dersler geçilirse ${summary.remainingAfterCurrent}` : "kredi"} />
        <Kpi label="Bu dönem" value={summary.inProgress.length} hint={`ders, ${summary.inProgressCredit} kredi`} />
        <Kpi label="Kalınan" value={summary.failed.length} hint={`ders, ${summary.failedCredit} kredi`} />
      </div>
      <p className="flex flex-wrap items-center gap-2 text-sm text-lead">
        Önceki kredi (bizden önce kazanılan toplam):
        {editable ? <PriorCreditInput studentId={studentId} initial={summary.prior} /> : <b className="text-graphite">{summary.prior ?? "girilmedi"}</b>}
        {summary.prior === null && <span className="text-amber-800">Girilmezse toplam ve kalan kredi eksik hesaplanır.</span>}
      </p>
      {summary.unknownCredit > 0 && <p className="text-sm text-amber-800">{summary.unknownCredit} dersin kredisi dönem dersleri listesinde yok; 0 sayıldı.</p>}
      {summary.failed.length > 0 ? (
        <div className="card space-y-2 p-4 text-sm">
          <h3 className="font-semibold">Sonraki dönem için öneri <span className="font-normal text-lead">· en çok {settings.termMax} kredi</span></h3>
          <ul className="space-y-1">
            {summary.suggested.map((c) => (
              <li key={c.subjectId}>{courseLine(c)} <span className="text-lead">· {c.year}–{c.year + 1} {c.term}. dönem: {formatOfficialScore(c.official)}</span></li>
            ))}
          </ul>
          <p className="text-lead">Önerilen {summary.suggested.length} ders, {summary.suggestedCredit} kredi. Öneri yalnızca bizde kaydı olan ve geçilmeyen derslerden yapılır; en eski dönemde kalınan ders önce gelir.</p>
          {summary.later.length > 0 && (
            <details>
              <summary className="cursor-pointer">Sınıra sığmayan {summary.later.length} ders</summary>
              <ul className="mt-1 space-y-1">{summary.later.map((c) => <li key={c.subjectId}>{courseLine(c)}</li>)}</ul>
            </details>
          )}
        </div>
      ) : <p className="text-sm text-lead">Bizde kaydı olup geçilmeyen ders yok.</p>}
      {summary.noResult.length > 0 && (
        <p className="text-sm text-lead">Geçmiş dönemde alınıp resmî sonucu girilmeyen {summary.noResult.length} ders var: {summary.noResult.map((c) => c.code).join(", ")}.</p>
      )}
    </section>
  );
}
