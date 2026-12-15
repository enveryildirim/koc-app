/**
 * Haftalık veli raporu — veri katmanı (sunucu).
 * Haftanın özeti mevcut veli karnesi hesabından (`parentReports`) türetilir; ParentDispatch tablosu
 * haftanın öğretmen notunu ve gönderim kaydını tutar. Gerçek gönderim (WhatsApp, kopyalama) tarayıcıda
 * kullanıcı tarafından yapılır; burada yalnızca kaydı işlenir. SMS sağlayıcısı eklendiğinde
 * `channel` için yeni bir değer ve gönderen fonksiyon eklenecek.
 */
import { prisma } from "@/shared/db";
import { invalid } from "@/shared/errors";
import { addDays, ymd } from "@/shared/date";
import { field, parse, z } from "@/shared/validation";
import type { StudentFilter } from "@/modules/enrollment/server";
import { parentReports, parentShares } from "./parentReport";
import {
  DEFAULT_WEEKLY_TEMPLATE,
  DISPATCH_CHANNELS,
  REPORT_PERIODS,
  isReportPeriod,
  normalizeWeeklyTemplate,
  type DispatchChannel,
  type ReportPeriod,
  type WeeklyDigest,
  type WeeklyTemplate,
} from "../weekly";

const TEMPLATE_KEY = "weekly";
const PERIOD_KEY = "parentReportPeriod";

// Rapor aralığının ilk günü (sıklığa göre Pazartesi ya da Perşembe olabilir)
const weekStart = field.ymd("Rapor aralığının başlangıcı geçerli bir tarih olmalı.");
const templateText = (def: string) => z.string().max(500, "En fazla 500 karakter girin.").default(def);
const studentIds = z
  .array(z.string())
  .nullish()
  .transform((a) => (a ?? []).slice(0, 2000));

const WeeklyInput = z.discriminatedUnion(
  "action",
  [
    z.object({
      action: z.literal("template"),
      template: z.object({ intro: templateText(DEFAULT_WEEKLY_TEMPLATE.intro), outro: templateText(DEFAULT_WEEKLY_TEMPLATE.outro) }, "Geçersiz şablon."),
    }),
    z.object({ action: z.literal("note"), weekStart, studentId: field.id("Öğrenci bulunamadı."), note: field.optText(1000) }),
    z.object({
      action: z.literal("sent"),
      confirmed: z.boolean().default(false),
      weekStart,
      channel: z.string("Geçersiz kanal.").refine((c): c is DispatchChannel => c in DISPATCH_CHANNELS, "Geçersiz kanal."),
      // Toplu işaret: mesaj sessizce kırpılır, başka kurumun öğrencisi atlanır
      items: z
        .array(z.object({ studentId: z.string(), message: z.string().nullish() }))
        .nullish()
        .transform((a) => (a ?? []).slice(0, 2000).map((i) => ({ studentId: i.studentId, message: (i.message ?? "").slice(0, 5000) }))),
    }),
    z.object({ action: z.literal("unsent"), weekStart, studentIds }),
  ],
  "Geçersiz işlem.",
);

export async function weeklyTemplate(ownerId: string): Promise<WeeklyTemplate> {
  const row = await prisma.setting.findUnique({ where: { ownerId_key: { ownerId, key: TEMPLATE_KEY } } });
  try {
    return normalizeWeeklyTemplate(row ? JSON.parse(row.value) : null);
  } catch {
    return normalizeWeeklyTemplate(null);
  }
}

/** Birimin veli raporu sıklığı; ayar yoksa `fallback` (türün varsayılanı). */
export async function reportPeriod(ownerId: string, fallback: ReportPeriod = "WEEKLY"): Promise<ReportPeriod> {
  const row = await prisma.setting.findUnique({ where: { ownerId_key: { ownerId, key: PERIOD_KEY } } });
  return isReportPeriod(row?.value) ? row.value : fallback;
}

const PeriodInput = z.object({ period: z.enum(Object.keys(REPORT_PERIODS) as [ReportPeriod, ...ReportPeriod[]], "Geçersiz rapor sıklığı.") });

/** Gövde: { period: "WEEKLY" | "HALF_WEEK" | "BIWEEKLY" }. */
export async function saveReportPeriod(ownerId: string, input: unknown): Promise<ReportPeriod> {
  const { period } = parse(PeriodInput, input);
  await prisma.setting.upsert({
    where: { ownerId_key: { ownerId, key: PERIOD_KEY } },
    create: { ownerId, key: PERIOD_KEY, value: period },
    update: { value: period },
  });
  return period;
}

/** Filtredeki öğrencilerin rapor aralığı özeti, paylaşım bilgisi ve o aralığın gönderim kaydı. */
export async function weeklyReports(ownerId: string, filter: StudentFilter, weekStart: string, weekEnd = addDays(weekStart, 6)) {
  const today = ymd();
  const horizon = addDays(today > weekEnd ? today : weekEnd, 7);
  const [reports, shares] = await Promise.all([parentReports(ownerId, filter, weekStart, weekEnd), parentShares(ownerId, filter)]);
  const dispatches = await prisma.parentDispatch.findMany({
    where: { ownerId, weekStart, studentId: { in: shares.map((s) => s.id) } },
  });
  const byStudent = new Map(dispatches.map((d) => [d.studentId, d]));
  const reportOf = new Map(reports.map((r) => [r.student.id, r]));

  return shares.flatMap((share) => {
    // İki sorgu arasında eklenen öğrencinin raporu olmayabilir; o satır atlanır
    const r = reportOf.get(share.id);
    if (!r) return [];
    const att = r.attendance;
    const digest: WeeklyDigest = {
      exams: r.exams.map((e) => ({ name: e.name, totalNet: e.totalNet, classAvg: e.classAvg, score: e.score })),
      assessments: r.assessments.map((a) => ({ course: a.course, title: a.title, percent: a.absent ? null : a.percent })),
      homework: { done: r.homework.counts.DONE ?? 0, partial: r.homework.counts.PARTIAL ?? 0, notDone: r.homework.counts.NOT_DONE ?? 0 },
      attendance: {
        total: att.total,
        absent: att.counts.ABSENT ?? 0,
        late: att.counts.LATE ?? 0,
        excused: att.counts.EXCUSED ?? 0,
        absentSubjects: [...new Set(att.list.filter((a) => a.status === "ABSENT").map((a) => a.subject))],
      },
      upcoming: r.upcoming.filter((u) => u.start <= horizon).map((u) => ({ title: u.title, start: u.start })),
      topics: r.topics.map((t) => ({ subject: t.subject, done: t.done.map((x) => x.topic), next: t.next.map((x) => x.topic) })),
    };
    const d = byStudent.get(share.id);
    return [
      {
        ...share,
        digest,
        dispatch: {
          note: d?.note ?? "",
          channel: d?.channel ?? "",
          sentAt: d?.sentAt?.toISOString() ?? null,
          confirmedAt: d?.confirmedAt?.toISOString() ?? null,
        },
      },
    ];
  });
}

export type WeeklyRow = Awaited<ReturnType<typeof weeklyReports>>[number];

/**
 * Haftalık rapor işlemleri:
 *  - note:     { studentId, weekStart, note }               haftanın öğretmen notu
 *  - sent:     { weekStart, channel, items: [{ studentId, message }] }   gönderildi olarak işaretle
 *  - unsent:   { weekStart, studentIds }                      işareti kaldır
 *  - template: { template: { intro, outro } }                kurum şablonu
 * Başka kurumun öğrencileri sessizce atlanır.
 */
export async function updateWeekly(ownerId: string, input: unknown) {
  const body = parse(WeeklyInput, input);
  if (body.action === "template") {
    const value = body.template;
    await prisma.setting.upsert({
      where: { ownerId_key: { ownerId, key: TEMPLATE_KEY } },
      create: { ownerId, key: TEMPLATE_KEY, value: JSON.stringify(value) },
      update: { value: JSON.stringify(value) },
    });
    return { template: value };
  }

  const { weekStart } = body;
  const own = async (ids: string[]) => {
    const rows = await prisma.student.findMany({ where: { ownerId, id: { in: ids } }, select: { id: true } });
    return new Set(rows.map((r) => r.id));
  };
  const upsert = (studentId: string, data: { note?: string; channel?: string; message?: string; sentAt?: Date | null; confirmedAt?: Date | null }) =>
    prisma.parentDispatch.upsert({
      where: { studentId_weekStart: { studentId, weekStart } },
      create: { ownerId, studentId, weekStart, ...data },
      update: data,
    });

  if (body.action === "note") {
    const ids = await own([body.studentId]);
    if (!ids.size) throw invalid("Öğrenci bulunamadı.");
    const { note } = body;
    await upsert([...ids][0], { note });
    return { note };
  }
  if (body.action === "sent") {
    const { channel, items } = body;
    const ids = await own(items.map((i) => i.studentId));
    const sentAt = new Date();
    for (const i of items) {
      if (!ids.has(i.studentId)) continue;
      await upsert(i.studentId, { channel, message: i.message, sentAt, ...(body.confirmed ? { confirmedAt: sentAt } : {}) });
    }
    return { sentAt: sentAt.toISOString(), count: ids.size };
  }
  const ids = await own(body.studentIds);
  await prisma.parentDispatch.updateMany({ where: { ownerId, weekStart, studentId: { in: [...ids] } }, data: { sentAt: null, confirmedAt: null, channel: "" } });
  return { count: ids.size };
}
