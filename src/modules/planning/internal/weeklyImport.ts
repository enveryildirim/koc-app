import { prisma } from "@/shared/db";
import { invalid } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { academicYearForDate, classroomsOf } from "@/modules/enrollment/server";
import { schoolYearOf } from "../calendar";
import { isHolidayWeek } from "../plan";
import { createPlan, holidayRanges, updatePlan } from "./lessonPlans";

const isYmd = (v: string) => field.ymd().safeParse(v).success;

const PlanRow = z
  .object({
    // Ders adı 60 karakterde kırpılır (tablodan gelen uzun başlıklar reddedilmez)
    subject: z.string("Ders adı boş olamaz.").trim().min(1, "Ders adı boş olamaz.").transform((s) => s.slice(0, 60)),
    startDate: z.string().catch(""),
    source: z.string().default(""),
  })
  .superRefine((p, ctx) => {
    if (!isYmd(p.startDate)) ctx.addIssue({ code: "custom", message: `${p.subject}: başlangıç tarihi geçersiz.` });
  });

const IZIN_MSG = "İzin haftası tarihi geçersiz.";
const IzinRow = z
  .object({ start: field.ymd(IZIN_MSG), end: field.ymd(IZIN_MSG), label: z.string().nullish() })
  .refine((w) => w.end >= w.start, IZIN_MSG);

const WeeklyImportInput = z.object({
  classroomIds: field.ids("En az bir sınıf seçin."),
  plans: z
    .array(PlanRow, "İçe aktarılacak ders yok.")
    .min(1, "İçe aktarılacak ders yok.")
    .max(30, "Tek seferde en fazla 30 ders içe aktarılabilir."),
  izin: z.array(IzinRow, IZIN_MSG).default([]),
  // Tablodaki ders haftaları yalnızca uyarı içindir: geçersiz olanlar atlanır
  teachWeeks: z
    .array(z.unknown())
    .default([])
    .transform((a) => a.map(String).filter(isYmd)),
  addHolidays: z.boolean().default(false),
  replace: z.boolean().default(false),
});

/**
 * Haftalık planı (tablodan dönüştürülmüş ders planları) seçilen sınıflara kaydeder.
 * Gövde: { classroomIds, plans: [{ subject, startDate, source }], izin: [{ start, end, label }], addHolidays, replace, teachWeeks }
 *  - addHolidays: izin haftaları sınıfa özel tatil olarak takvime eklenir (aynı aralıkta tatil varsa eklenmez).
 *  - replace: sınıfın o ders için o yıla ait planı varsa yeniden yazılır ("işlendi" bilgisi aynı adlı konularda korunur);
 *    değilse atlanır.
 *  - teachWeeks: tablodaki ders haftaları (Pazartesi). Takvimde tatil olan bir ders haftası varsa uyarı döner,
 *    çünkü dağıtım o haftayı atlar ve tarihler tablodan kayar.
 */
export async function importWeeklyPlans(ownerId: string, input: unknown) {
  const { classroomIds: ids, plans, izin, teachWeeks, addHolidays, replace } = parse(WeeklyImportInput, input);
  const classes = new Map((await classroomsOf(ownerId)).map((c) => [c.id, c.name]));
  const targets = ids.map((id) => {
    const name = classes.get(id);
    if (name === undefined) throw invalid("Sınıf bulunamadı.");
    return { id, name };
  });

  const yearsByDate = new Map(await Promise.all([...new Set(plans.map((p) => p.startDate))].map(async (date) => (
    [date, (await academicYearForDate(ownerId, date))?.year ?? schoolYearOf(date)] as const
  ))));
  let holidaysAdded = 0;
  if (addHolidays) {
    for (const id of ids) {
      for (const z of izin) {
        const exists = await prisma.calendarEvent.findFirst({
          where: { ownerId, kind: "HOLIDAY", startDate: { lte: z.start }, endDate: { gte: z.end }, OR: [{ classroomId: null }, { classroomId: id }] },
        });
        if (exists) continue;
        await prisma.calendarEvent.create({
          data: { ownerId, kind: "HOLIDAY", title: (z.label || "İzin haftası").slice(0, 80), startDate: z.start, endDate: z.end, classroomId: id, parentVisible: true },
        });
        holidaysAdded++;
      }
    }
  }

  const created: string[] = [];
  const replaced: string[] = [];
  const skipped: string[] = [];
  const warnings: string[] = [];
  for (const { id, name: cname } of targets) {
    for (const p of plans) {
      const subject = p.subject;
      const year = yearsByDate.get(p.startDate) ?? schoolYearOf(p.startDate);
      const existing = await prisma.lessonPlan.findUnique({ where: { ownerId_classroomId_subject_year: { ownerId, classroomId: id, subject, year } } });
      if (existing && !replace) {
        skipped.push(`${cname} · ${subject}`);
        continue;
      }
      if (existing) {
        await updatePlan(ownerId, existing.id, { source: p.source, startDate: p.startDate });
        replaced.push(`${cname} · ${subject}`);
      } else {
        await createPlan(ownerId, { classroomId: id, subject, year, startDate: p.startDate, source: p.source });
        created.push(`${cname} · ${subject}`);
      }
    }
    // Takvimde tatil görünen ders haftaları: dağıtım bunları atlar, tarihler tablodan kayar
    const years = [...new Set(yearsByDate.values())];
    const hol = (await Promise.all(years.map((y) => holidayRanges(ownerId, id, y)))).flat();
    const clash = teachWeeks.filter((w) => isHolidayWeek(w, hol));
    if (clash.length) warnings.push(`${cname}: tablodaki ${clash.length} ders haftası takvimde tatil (${clash.slice(0, 3).join(", ")}${clash.length > 3 ? "…" : ""}); bu derslerin tarihleri tablodan kayabilir.`);
  }
  return { created, replaced, skipped, holidaysAdded, warnings };
}
