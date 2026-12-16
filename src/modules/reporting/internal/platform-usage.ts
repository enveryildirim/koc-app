import { prisma } from "@/shared/db";
import { addDays, ymd } from "@/shared/date";

/*
 * Platform yöneticisi için kullanım özeti: hangi birim uygulamayı ne kadar kullanıyor. Kişisel veri toplanmaz;
 * yalnızca var olan kayıtların sayısı ve hesapların birimde son görülme anı okunur. Geri bildirim görüşmesinde
 * "hangi ekranı hiç açmadınız?" sorusunu buradan çıkarırız.
 */

export const USAGE_DAYS = 30;

/** Son `USAGE_DAYS` günde birimde yapılanlar. */
export type UsageCounts = { attendance: number; exams: number; homework: number; assessments: number; questions: number; events: number };

export type UnitUsage = {
  id: string;
  name: string;
  type: string;
  group: string;
  sample: boolean;
  students: number;
  staff: number;
  /** Hesapla giren üye sayısı (yönetici, mesul, havuz üyesi) */
  accounts: number;
  /** Son `USAGE_DAYS` günde birime giren hesap ve personel linki sayısı */
  activePeople: number;
  /** Hesap ya da personel linkiyle en son giriş */
  lastSeenAt: Date | null;
  recent: UsageCounts;
};

const countBy = (rows: { ownerId: string; _count: { _all: number } }[]) =>
  new Map(rows.map((r) => [r.ownerId, r._count._all]));

/** Bütün birimlerin kullanım özeti; son görülene göre (hiç girilmeyenler sonda), örnek birimler en sonda. */
export async function platformUsage(now = new Date()): Promise<UnitUsage[]> {
  const since = new Date(now.getTime() - USAGE_DAYS * 86_400_000);
  const sinceDay = addDays(ymd(now), -USAGE_DAYS);
  const recent = { gte: since };

  const [units, students, staff, memberships, links, attendance, exams, homework, assessments, questions, events] = await Promise.all([
    prisma.institution.findMany({
      select: { id: true, name: true, type: true, group: { select: { name: true } }, sample: { select: { institutionId: true } } },
    }),
    prisma.student.groupBy({ by: ["ownerId"], where: { external: false }, _count: { _all: true } }),
    prisma.teacher.groupBy({ by: ["ownerId"], where: { archivedAt: null }, _count: { _all: true } }),
    prisma.institutionMembership.findMany({ select: { institutionId: true, lastSeenAt: true } }),
    prisma.accessLink.findMany({ select: { ownerId: true, lastUsedAt: true } }),
    // Yoklaması alınmış ders: en az bir öğrencinin durumu işaretlenmiş
    prisma.lessonSession.groupBy({ by: ["ownerId"], where: { date: { gte: sinceDay }, attendances: { some: {} } }, _count: { _all: true } }),
    prisma.exam.groupBy({ by: ["ownerId"], where: { createdAt: recent }, _count: { _all: true } }),
    prisma.homework.groupBy({ by: ["ownerId"], where: { assignedAt: recent }, _count: { _all: true } }),
    prisma.assessment.groupBy({ by: ["ownerId"], where: { createdAt: recent }, _count: { _all: true } }),
    prisma.questionItem.groupBy({ by: ["ownerId"], where: { createdAt: recent }, _count: { _all: true } }),
    prisma.calendarEvent.groupBy({ by: ["ownerId"], where: { createdAt: recent }, _count: { _all: true } }),
  ]);

  const counts = {
    students: countBy(students), staff: countBy(staff), attendance: countBy(attendance), exams: countBy(exams),
    homework: countBy(homework), assessments: countBy(assessments), questions: countBy(questions), events: countBy(events),
  };
  const seen = new Map<string, { accounts: number; active: number; last: Date | null }>();
  const see = (unit: string, at: Date | null, account: boolean) => {
    const s = seen.get(unit) ?? { accounts: 0, active: 0, last: null };
    if (account) s.accounts++;
    if (at && at >= since) s.active++;
    if (at && (!s.last || at > s.last)) s.last = at;
    seen.set(unit, s);
  };
  for (const m of memberships) see(m.institutionId, m.lastSeenAt, true);
  for (const l of links) see(l.ownerId, l.lastUsedAt, false);

  const rows = units.map<UnitUsage>((u) => {
    const s = seen.get(u.id);
    const n = (map: Map<string, number>) => map.get(u.id) ?? 0;
    return {
      id: u.id, name: u.name, type: u.type, group: u.group.name, sample: !!u.sample,
      students: n(counts.students), staff: n(counts.staff), accounts: s?.accounts ?? 0,
      activePeople: s?.active ?? 0, lastSeenAt: s?.last ?? null,
      recent: {
        attendance: n(counts.attendance), exams: n(counts.exams), homework: n(counts.homework),
        assessments: n(counts.assessments), questions: n(counts.questions), events: n(counts.events),
      },
    };
  });
  const order = (u: UnitUsage) => (u.sample ? 2 : u.lastSeenAt ? 0 : 1);
  return rows.sort((a, b) => order(a) - order(b) || (b.lastSeenAt?.getTime() ?? 0) - (a.lastSeenAt?.getTime() ?? 0) || a.name.localeCompare(b.name, "tr"));
}

