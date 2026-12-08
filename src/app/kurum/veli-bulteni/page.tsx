import Link from "next/link";
import { classroomsOf } from "@/modules/enrollment/server";
import { institutionName, requireOwner } from "@/modules/identity/server";
import { isWeekStart, lastWeekStart, mondayOf, weekLabel } from "@/modules/reporting";
import { successScores, weeklyReports, weeklyTemplate } from "@/modules/reporting/server";
import WeeklyPanel from "@/modules/reporting/ui/parent/WeeklyPanel";
import { addDays, ymd } from "@/shared/date";
import { Empty, PageHeader } from "@/shared/ui/kurum";
import ParentReportTabs from "../_ui/ParentReportTabs";

export const dynamic = "force-dynamic";

type SP = Promise<{ class?: string; week?: string }>;

/** Haftalık veli raporu: seçilen haftanın özetini her veliye kısa bir mesajla gönderme. */
export default async function Page({ searchParams }: { searchParams: SP }) {
  const ownerId = await requireOwner();
  const sp = await searchParams;
  const classes = await classroomsOf(ownerId);
  const classId = classes.find((c) => c.id === sp.class)?.id ?? classes[0]?.id ?? "";
  const week = isWeekStart(sp.week) ? sp.week : lastWeekStart();
  const thisWeek = mondayOf(ymd());
  const href = (q: Record<string, string>) => `/kurum/veli-bulteni?${new URLSearchParams({ class: classId, week, ...q })}`;
  const header = (
    <>
      <PageHeader title="Veli raporları" sub="Haftanın deneme, ödev ve devam özetini her veliye kısa bir mesajla gönderin." />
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
    weeklyReports(ownerId, { classroomId: classId }, week),
    weeklyTemplate(ownerId),
    institutionName(ownerId),
    successScores(ownerId, { classroomId: classId }),
  ]);
  const riskOf = new Map(scores.rows.map((r) => [r.id, { level: r.level, reasons: r.reasons }]));
  const chip = (on: boolean) => (on ? "btn-primary px-3 py-1.5 text-xs" : "btn-secondary px-3 py-1.5 text-xs");

  return (
    <>
      {header}
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <Link href={href({ week: addDays(week, -7) })} className="btn-secondary px-2.5 py-1.5 text-xs" aria-label="Önceki hafta">‹</Link>
        <span className="min-w-[11rem] text-center text-sm font-semibold">{weekLabel(week)}</span>
        <Link
          href={href({ week: addDays(week, 7) })}
          className={`btn-secondary px-2.5 py-1.5 text-xs ${addDays(week, 7) > thisWeek ? "pointer-events-none opacity-40" : ""}`}
          aria-label="Sonraki hafta"
        >
          ›
        </Link>
        {week === thisWeek && <span className="text-xs text-amber-700">Bu hafta henüz bitmedi.</span>}
        <span className="ml-3 text-sm font-medium text-lead">Sınıf</span>
        {classes.map((c) => (
          <Link key={c.id} href={href({ class: c.id })} className={chip(c.id === classId)}>{c.name}</Link>
        ))}
        <Link href={`/kurum/veli-karnesi/yazdir?class=${classId}&from=${week}&to=${addDays(week, 6)}`} className="btn-secondary ml-auto px-3 py-1.5 text-xs">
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
          template={template}
          rows={rows.map((r) => ({ ...r, risk: riskOf.get(r.id) ?? null }))}
        />
      )}
    </>
  );
}
