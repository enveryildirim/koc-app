import Link from "next/link";
import { classroomsOf } from "@/modules/enrollment/server";
import { institutionName, isAccountOwner, requireOwner } from "@/modules/identity/server";
import { REPORT_PERIODS, isPeriodStart, lastPeriodStart, nextPeriodStart, periodEnd, periodLabel, periodStartOf, previousPeriodStart } from "@/modules/reporting";
import { reportPeriod, successScores, weeklyReports, weeklyTemplate } from "@/modules/reporting/server";
import ReportPeriodForm from "@/modules/reporting/ui/parent/ReportPeriodForm";
import WeeklyPanel from "@/modules/reporting/ui/parent/WeeklyPanel";
import { ymd } from "@/shared/date";
import { experienceFor } from "../_turler/sunucu";
import { Empty, PageHeader } from "@/shared/ui/kurum";
import ParentReportTabs from "../_ui/ParentReportTabs";

export const dynamic = "force-dynamic";

type SP = Promise<{ class?: string; week?: string }>;

/**
 * Düzenli veli raporu: seçilen rapor aralığının özetini her veliye kısa bir mesajla gönderme. Aralık birimin rapor
 * sıklığından gelir (haftalık, haftada iki, iki haftada bir; varsayılanı türün deneyiminde). `week` aralığın ilk günüdür.
 */
export default async function Page({ searchParams }: { searchParams: SP }) {
  const ownerId = await requireOwner();
  const sp = await searchParams;
  const [classes, experience, owner] = await Promise.all([classroomsOf(ownerId), experienceFor(ownerId), isAccountOwner()]);
  const period = await reportPeriod(ownerId, experience.reportPeriod);
  const classId = classes.find((c) => c.id === sp.class)?.id ?? classes[0]?.id ?? "";
  const week = isPeriodStart(sp.week, period) ? sp.week : lastPeriodStart(period);
  const current = periodStartOf(ymd(), period);
  const next = nextPeriodStart(week, period);
  const href = (q: Record<string, string>) => `/kurum/veli-bulteni?${new URLSearchParams({ class: classId, week, ...q })}`;
  const header = (
    <>
      <PageHeader title="Veli raporları" sub="Deneme, ödev ve devam özetini her veliye kısa bir mesajla gönderin." />
      <ParentReportTabs active="weekly" classId={classId} />
    </>
  );

  if (!classes.length) {
    return (
      <>
        {header}
        <Empty>Önce sınıf ve öğrenci ekleyin.</Empty>
      </>
    );
  }

  const [rows, template, institution, scores] = await Promise.all([
    weeklyReports(ownerId, { classroomId: classId }, week, periodEnd(week, period)),
    weeklyTemplate(ownerId),
    institutionName(ownerId),
    successScores(ownerId, { classroomId: classId }),
  ]);
  const riskOf = new Map(scores.rows.map((r) => [r.id, { level: r.level, reasons: r.reasons }]));
  const chip = (on: boolean) => (on ? "btn-primary px-3 py-1.5 text-xs" : "btn-secondary px-3 py-1.5 text-xs");

  return (
    <>
      {header}
      <div className="no-print mb-3">
        {owner ? (
          <ReportPeriodForm initial={period} fallback={experience.reportPeriod} />
        ) : (
          <p className="text-sm text-lead">Rapor sıklığı: {REPORT_PERIODS[period]}</p>
        )}
      </div>
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <Link href={href({ week: previousPeriodStart(week, period) })} className="btn-secondary px-2.5 py-1.5 text-xs" aria-label="Önceki rapor aralığı">‹</Link>
        <span className="min-w-[11rem] text-center text-sm font-semibold">{periodLabel(week, period)}</span>
        <Link
          href={href({ week: next })}
          className={`btn-secondary px-2.5 py-1.5 text-xs ${next > current ? "pointer-events-none opacity-40" : ""}`}
          aria-label="Sonraki rapor aralığı"
        >
          ›
        </Link>
        {week === current && <span className="text-xs text-amber-700">Bu aralık henüz bitmedi.</span>}
        <span className="ml-3 text-sm font-medium text-lead">Sınıf</span>
        {classes.map((c) => (
          <Link key={c.id} href={href({ class: c.id })} className={chip(c.id === classId)}>{c.name}</Link>
        ))}
        <Link href={`/kurum/veli-karnesi/yazdir?class=${classId}&from=${week}&to=${periodEnd(week, period)}`} className="btn-secondary ml-auto px-3 py-1.5 text-xs">
          Karneleri yazdır
        </Link>
      </div>
      {rows.length === 0 ? (
        <Empty>Bu sınıfta öğrenci yok.</Empty>
      ) : (
        <WeeklyPanel
          key={`${classId}|${week}`}
          institution={institution}
          weekStart={week}
          period={period}
          template={template}
          rows={rows.map((r) => ({ ...r, risk: riskOf.get(r.id) ?? null }))}
          canShare={owner}
        />
      )}
    </>
  );
}
