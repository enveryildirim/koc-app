/**
 * Ders kataloğu ve düzey listesini kurumun mevcut verisinden doldurur ve kayıtları kataloğa bağlar. Tekrar çalıştırılabilir.
 * Komut satırı: scripts/catalog-backfill.ts. Seed de sonunda çağırır.
 *
 * 1) Katalog: ders adları Course, QuestionItem, CurriculumTopic, Homework, LessonPlan; düzeyler Classroom.level, QuestionItem.grade,
 *    CurriculumTopic.grade. Öğretmenin kişisel soruları (PersonalQuestion) kişiye aittir, kaynak sayılmaz. Yazılış farkları
 *    (büyük/küçük harf, şapka, kesme, eş adlar) tek derste birleşir; ad olarak önce katalogdaki, sonra Dersler'deki, sonra
 *    müfredattaki, sonra en çok kullanılan yazılış alınır. Birleşik ders adı ("Maksûd ve Avâmil"; iki parça da ayrı ders olarak varsa)
 *    katalogda açılmaz; bu adla girilmiş sorular ilk derse taşınır.
 * 2) Bağ: her kayda subjectId / levelId yazılır, adı katalogdaki yazılış olur. Aynı sınıfta aynı derse düşen sınıf dersleri ve aynı
 *    yılın yıllık planları önce tek kayıtta birleşir (catalog-merge.ts), raporda listelenir.
 */
import type { PrismaClient } from "@prisma/client";
import { combinedFirstKey, gradeSortKey, levelKey, normGrade, subjectKey, suggestLevelCode, suggestSubjectCode } from "../src/modules/catalog/index";
import { guessCourseKind } from "../src/modules/schedule/labels";
import { mergeCourseInto, mergePlanGroup } from "./catalog-merge";

type Spelling = { name: string; uses: number; rank: number };
type Log = (line: string) => void;

/** Bir anahtar için yazılışları toplar; rank küçük olan (katalog < Dersler < müfredat < diğer) ve çok kullanılan kazanır. */
function collect() {
  const m = new Map<string, Map<string, Spelling>>();
  const add = (raw: string, uses: number, rank: number, keyOf: (s: string) => string, clean: (s: string) => string) => {
    const name = clean(raw);
    const key = keyOf(name);
    if (!key) return;
    const byName = m.get(key) ?? new Map<string, Spelling>();
    const s = byName.get(name) ?? { name, uses: 0, rank };
    s.uses += uses;
    s.rank = Math.min(s.rank, rank);
    byName.set(name, s);
    m.set(key, byName);
  };
  const pick = (key: string) => [...m.get(key)!.values()].sort((a, b) => a.rank - b.rank || b.uses - a.uses)[0].name;
  return { m, add, pick };
}

const squash = (s: string) => String(s ?? "").trim().replace(/\s+/g, " ");
const sk = (s: string) => subjectKey(squash(s));
const lk = (s: string) => levelKey(normGrade(squash(s)));

/** Verisi olan kurumlar. */
export async function catalogOwners(prisma: PrismaClient) {
  const tables = await Promise.all([
    prisma.course.findMany({ select: { ownerId: true }, distinct: ["ownerId"] }),
    prisma.questionItem.findMany({ select: { ownerId: true }, distinct: ["ownerId"] }),
    prisma.curriculumTopic.findMany({ select: { ownerId: true }, distinct: ["ownerId"] }),
    prisma.classroom.findMany({ select: { ownerId: true }, distinct: ["ownerId"] }),
  ]);
  return [...new Set(tables.flat().map((r) => r.ownerId))];
}

/**
 * Bağlı kayıtlarda kimlik kazanır: ad sütunu katalogdaki addan farklıysa (katalogda ad değişmiş, yansıtma yarım kalmış) ad katalogdakine
 * eşitlenir. Böylece aşağıdaki ada göre bağlama eski adla yeni ders açmaz. Yıllık planda (sınıf, ad, yıl) tekil olduğu için çakışan plan
 * eski adıyla kalır. Eşitlenen satır sayısını döndürür.
 */
export async function alignNames(prisma: PrismaClient, ownerId: string) {
  const [subjects, levels] = await Promise.all([prisma.subject.findMany({ where: { ownerId } }), prisma.level.findMany({ where: { ownerId } })]);
  let n = 0;
  for (const s of subjects) {
    const where = { ownerId, subjectId: s.id };
    const r = await prisma.$transaction([
      prisma.course.updateMany({ where: { ...where, name: { not: s.name } }, data: { name: s.name } }),
      prisma.scheduleSlot.updateMany({ where: { ownerId, course: { subjectId: s.id }, subject: { not: s.name } }, data: { subject: s.name } }),
      prisma.homework.updateMany({ where: { ...where, subject: { not: s.name } }, data: { subject: s.name } }),
      prisma.questionItem.updateMany({ where: { ...where, subject: { not: s.name } }, data: { subject: s.name } }),
      prisma.curriculumTopic.updateMany({ where: { ...where, subject: { not: s.name } }, data: { subject: s.name } }),
    ]);
    n += r.reduce((a, x) => a + x.count, 0);
    const stale = await prisma.lessonPlan.findMany({ where: { ...where, subject: { not: s.name } }, select: { id: true, classroomId: true, year: true } });
    for (const p of stale) {
      const clash = await prisma.lessonPlan.findFirst({ where: { ownerId, classroomId: p.classroomId, year: p.year, subject: s.name }, select: { id: true } });
      if (!clash) n += (await prisma.lessonPlan.updateMany({ where: { id: p.id }, data: { subject: s.name } })).count;
    }
  }
  for (const l of levels) {
    const where = { ownerId, levelId: l.id };
    const r = await prisma.$transaction([
      prisma.classroom.updateMany({ where: { ...where, level: { not: l.name } }, data: { level: l.name } }),
      prisma.questionItem.updateMany({ where: { ...where, grade: { not: l.name } }, data: { grade: l.name } }),
      prisma.curriculumTopic.updateMany({ where: { ...where, grade: { not: l.name } }, data: { grade: l.name } }),
    ]);
    n += r.reduce((a, x) => a + x.count, 0);
  }
  return n;
}

/**
 * Katalog anahtarlarını güncel kurala göre yeniden hesaplar (catalog > subjectKey / levelKey değişirse eski anahtarla aranan ad bulunamaz,
 * aynı ders ikinci kez açılırdı). Yeni kurala göre aynı anahtara düşen kayıtlar ("Mantık" / "Mantik") birleşir: en çok kullanılan
 * (eşitse eski olan) kalır, diğerinin bağlı kayıtları ona taşınır ve diğeri silinir. Ad sütunlarını sonra alignNames eşitler.
 * Aynı sınıfta iki sınıf dersi ya da aynı yılın iki yıllık planı aynı derse düşüyorsa onlar da birleşir (catalog-merge.ts).
 * Değişen kayıt sayısını döndürür.
 */
export async function rekeyCatalog(prisma: PrismaClient, ownerId: string, log: Log = () => {}) {
  let n = 0;
  const subjects = await prisma.subject.findMany({
    where: { ownerId },
    orderBy: { createdAt: "asc" },
    include: {
      _count: { select: { courses: true, questions: true, topics: true, homeworks: true, plans: true } },
      courses: { select: { id: true, classroomId: true, classroom: { select: { name: true } } } },
      plans: { select: { id: true, classroomId: true, year: true } },
    },
  });
  const sGroups = new Map<string, typeof subjects>();
  for (const s of subjects) sGroups.set(subjectKey(s.name), [...(sGroups.get(subjectKey(s.name)) ?? []), s]);
  for (const [key, group] of sGroups) {
    const uses = (s: (typeof subjects)[number]) => Object.values(s._count).reduce((a, b) => a + b, 0);
    const [keep, ...rest] = [...group].sort((a, b) => uses(b) - uses(a));
    const courseOf = new Map(keep.courses.map((c) => [c.classroomId, c.id]));
    const planOf = new Map(keep.plans.map((p) => [`${p.classroomId}|${p.year}`, p.id]));
    for (const o of rest) {
      // Aynı sınıfta iki sınıf dersi / aynı yılın iki planı aynı derse düşüyorsa önce onlar birleşir
      for (const c of o.courses) {
        const k = courseOf.get(c.classroomId);
        if (!k) continue;
        await mergeCourseInto(prisma, k, c.id);
        n++;
        log(`  ${c.classroom.name}: "${o.name}" sınıf dersi "${keep.name}" dersine katıldı`);
      }
      for (const p of o.plans) {
        const k = planOf.get(`${p.classroomId}|${p.year}`);
        if (!k) continue;
        const m = await mergePlanGroup(prisma, [k, p.id]);
        planOf.set(`${p.classroomId}|${p.year}`, m.keptId);
        n++;
        log(`  ${p.year} yıllık planları birleşti` + (m.unmatched ? ` (${m.unmatched} konu kalan planda yok, düştü)` : ""));
      }
      const move = { where: { ownerId, subjectId: o.id }, data: { subjectId: keep.id } };
      const r = await prisma.$transaction([
        prisma.course.updateMany(move),
        prisma.homework.updateMany(move),
        prisma.lessonPlan.updateMany(move),
        prisma.questionItem.updateMany(move),
        prisma.curriculumTopic.updateMany(move),
        prisma.subject.delete({ where: { id: o.id } }),
      ]);
      n += r.slice(0, 5).reduce((a, x) => a + (x as { count: number }).count, 0) + 1;
      for (const c of o.courses) if (!courseOf.has(c.classroomId)) courseOf.set(c.classroomId, c.id);
      for (const p of o.plans) if (!planOf.has(`${p.classroomId}|${p.year}`)) planOf.set(`${p.classroomId}|${p.year}`, p.id);
      log(`  "${o.name}" → "${keep.name}" dersiyle birleşti`);
    }
    if (keep.key !== key) n += (await prisma.subject.updateMany({ where: { id: keep.id }, data: { key } })).count;
  }

  const levels = await prisma.level.findMany({
    where: { ownerId },
    orderBy: { createdAt: "asc" },
    include: { _count: { select: { classrooms: true, questions: true, topics: true, curriculumPlans: true } } },
  });
  const lGroups = new Map<string, typeof levels>();
  for (const l of levels) lGroups.set(levelKey(l.name), [...(lGroups.get(levelKey(l.name)) ?? []), l]);
  for (const [key, group] of lGroups) {
    const uses = (l: (typeof levels)[number]) => l._count.classrooms + l._count.questions + l._count.topics + l._count.curriculumPlans;
    const [keep, ...rest] = [...group].sort((a, b) => uses(b) - uses(a));
    for (const o of rest) {
      const move = { where: { ownerId, levelId: o.id }, data: { levelId: keep.id } };
      const r = await prisma.$transaction([
        prisma.classroom.updateMany(move),
        prisma.questionItem.updateMany(move),
        prisma.curriculumTopic.updateMany(move),
        prisma.lessonPlan.updateMany({ where: { ownerId, curriculumLevelId: o.id }, data: { curriculumLevelId: keep.id } }),
        prisma.level.delete({ where: { id: o.id } }),
      ]);
      n += r.slice(0, 4).reduce((a, x) => a + (x as { count: number }).count, 0) + 1;
      log(`  Düzey "${o.name}" → "${keep.name}" ile birleşti`);
    }
    if (keep.key !== key) n += (await prisma.level.updateMany({ where: { id: keep.id }, data: { key } })).count;
  }
  return n;
}

/**
 * Kataloğa bağlanmamış kayıt sayısı (adı dolu, kimliği boş). Sunucu açılışı bunu sorar; sıfırdan büyükse doldurma çalışır.
 */
export async function unlinkedCount(prisma: PrismaClient) {
  const counts = await prisma.$transaction([
    prisma.course.count({ where: { subjectId: null } }),
    prisma.homework.count({ where: { subjectId: null, subject: { not: "" } } }),
    prisma.lessonPlan.count({ where: { subjectId: null } }),
    prisma.questionItem.count({ where: { OR: [{ subjectId: null, subject: { not: "" } }, { levelId: null, grade: { not: "" } }] } }),
    prisma.curriculumTopic.count({ where: { OR: [{ subjectId: null }, { levelId: null, grade: { not: "" } }] } }),
    prisma.classroom.count({ where: { levelId: null, level: { not: "" } } }),
  ]);
  return counts.reduce((a, b) => a + b, 0);
}

export async function backfillCatalog(prisma: PrismaClient, ownerId: string, opts: { apply: boolean; log?: Log }) {
  const log: Log = opts.log ?? (() => {});
  if (opts.apply) {
    const rekeyed = await rekeyCatalog(prisma, ownerId, log);
    if (rekeyed) log(`  Anahtarı güncellenen / birleşen katalog kaydı ve taşınan bağ: ${rekeyed}`);
    const aligned = await alignNames(prisma, ownerId);
    if (aligned) log(`  Katalogdaki adla eşitlenen bağlı kayıt: ${aligned}`);
  }
  const [courses, qs, topics, hws, plans, rooms, oldSubjects, oldLevels] = await Promise.all([
    prisma.course.findMany({ where: { ownerId }, select: { id: true, name: true, kind: true, subjectId: true, classroomId: true, classroom: { select: { name: true, level: true } } } }),
    prisma.questionItem.groupBy({ by: ["subject", "grade"], where: { ownerId }, _count: { _all: true } }),
    prisma.curriculumTopic.groupBy({ by: ["subject", "grade"], where: { ownerId }, _count: { _all: true } }),
    prisma.homework.groupBy({ by: ["subject"], where: { ownerId }, _count: { _all: true } }),
    prisma.lessonPlan.findMany({ where: { ownerId }, select: { id: true, subject: true, classroomId: true, year: true, classroom: { select: { name: true } } } }),
    prisma.classroom.findMany({ where: { ownerId }, select: { id: true, level: true } }),
    prisma.subject.findMany({ where: { ownerId } }),
    prisma.level.findMany({ where: { ownerId } }),
  ]);

  // ---- 1) Dersler
  const S = collect();
  oldSubjects.forEach((s) => S.add(s.name, 0, -1, subjectKey, squash)); // katalogdaki ad her zaman kazanır
  courses.forEach((c) => S.add(c.name, 1, 0, subjectKey, squash));
  topics.forEach((t) => S.add(t.subject, t._count._all, 1, subjectKey, squash));
  qs.forEach((q) => S.add(q.subject, q._count._all, 2, subjectKey, squash));
  hws.forEach((h) => S.add(h.subject, h._count._all, 2, subjectKey, squash));
  plans.forEach((p) => S.add(p.subject, 1, 2, subjectKey, squash));

  // Birleşik adlar: katalogda açılmaz, kayıtlar ilk derse bağlanır (katalogda zaten varsa birleşik sayılmaz)
  const keys = new Set(S.m.keys());
  const oldKeys = new Set(oldSubjects.map((s) => s.key));
  const combined = new Map<string, string>(); // birleşik anahtar → ilk dersin anahtarı
  for (const k of keys) {
    const first = oldKeys.has(k) ? null : combinedFirstKey(S.pick(k), keys);
    if (first) combined.set(k, first);
  }
  const target = (k: string) => combined.get(k) ?? k;

  // Tür sınıf dersinin özelliğidir (Matematik bir sınıfta okul, öbüründe hazırlık); katalogdaki tür yeni sınıf dersi için varsayılandır.
  // Sınıf dersi varsa en sık türü; yoksa adından açıkça anlaşılan tür; o da yoksa aynı düzeylerdeki derslerin en sık türü; o da yoksa okul
  const kindOf = new Map<string, string>();
  const courseKinds = new Map<string, Map<string, number>>();
  for (const c of courses) {
    const m = courseKinds.get(sk(c.name)) ?? new Map<string, number>();
    m.set(c.kind, (m.get(c.kind) ?? 0) + 1);
    courseKinds.set(sk(c.name), m);
  }
  for (const [k, m] of courseKinds) kindOf.set(k, [...m].sort((a, b) => b[1] - a[1])[0][0]);
  const levelsOfSubject = new Map<string, Set<string>>();
  for (const r of [...qs, ...topics]) {
    if (!r.grade) continue;
    const k = target(sk(r.subject));
    (levelsOfSubject.get(k) ?? levelsOfSubject.set(k, new Set()).get(k)!).add(lk(r.grade));
  }
  const kindsByLevel = new Map<string, Map<string, number>>();
  const vote = (l: string, kind: string) => {
    const counts = kindsByLevel.get(l) ?? new Map<string, number>();
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
    kindsByLevel.set(l, counts);
  };
  for (const c of courses) if (c.kind !== "STUDY") vote(lk(c.classroom.level), c.kind);
  for (const [k, lks] of levelsOfSubject) {
    if (kindOf.has(k)) continue;
    const kind = guessCourseKind(S.pick(k));
    if (kind !== "SCHOOL" && kind !== "STUDY") lks.forEach((l) => vote(l, kind));
  }
  const guessKind = (key: string, name: string) => {
    const own = guessCourseKind(name);
    if (own !== "SCHOOL") return own;
    const votes = new Map<string, number>();
    for (const l of levelsOfSubject.get(key) ?? []) for (const [kind, n] of kindsByLevel.get(l) ?? []) votes.set(kind, (votes.get(kind) ?? 0) + n);
    const best = [...votes].sort((a, b) => b[1] - a[1])[0];
    return best ? best[0] : own;
  };

  const existingSubject = new Map(oldSubjects.map((s) => [s.key, s]));
  const subjectCodes = new Set(oldSubjects.map((s) => s.code));
  const subjectRows = [...S.m.keys()]
    .filter((k) => !combined.has(k))
    .map((key) => {
      const name = S.pick(key);
      const old = existingSubject.get(key);
      const variants = [...S.m.get(key)!.values()].filter((v) => v.name !== name).map((v) => v.name);
      const uses = [...S.m.get(key)!.values()].reduce((a, v) => a + v.uses, 0);
      return { key, name: old?.name ?? name, old, variants, uses, kind: old?.kind ?? kindOf.get(key) ?? guessKind(key, name), inCourse: kindOf.has(key) };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "tr"))
    .map((r) => ({ ...r, code: r.old?.code ?? suggestSubjectCode(r.name, subjectCodes) }));

  // ---- 1) Düzeyler
  const L = collect();
  oldLevels.forEach((l) => L.add(l.name, 0, -1, levelKey, normGrade));
  rooms.forEach((r) => r.level && L.add(r.level, 1, 0, levelKey, normGrade));
  topics.forEach((t) => t.grade && L.add(t.grade, t._count._all, 1, levelKey, normGrade));
  qs.forEach((q) => q.grade && L.add(q.grade, q._count._all, 2, levelKey, normGrade));
  const existingLevel = new Map(oldLevels.map((l) => [l.key, l]));
  const levelCodes = new Set(oldLevels.map((l) => l.code));
  const levelRows = [...L.m.keys()]
    .map((key) => {
      const old = existingLevel.get(key);
      const name = old?.name ?? L.pick(key);
      const variants = [...L.m.get(key)!.values()].filter((v) => v.name !== name).map((v) => v.name);
      return { key, name, old, variants };
    })
    .sort((a, b) => gradeSortKey(a.name).localeCompare(gradeSortKey(b.name), "tr"))
    .map((r, i) => ({ ...r, code: r.old?.code ?? suggestLevelCode(r.name, levelCodes), order: r.old?.order ?? i + 1 }));

  // ---- Tekillik çakışmaları: aynı sınıfta aynı derse düşen sınıf dersleri / yıllık planlar
  const courseClash = new Map<string, string>(); // aynı sınıfta aynı derse düşen sınıf dersi → katılacağı ders
  const seenCourse = new Map<string, string>();
  for (const c of [...courses].sort((a, b) => (a.subjectId ? 0 : 1) - (b.subjectId ? 0 : 1) || a.name.localeCompare(b.name, "tr"))) {
    const k = `${c.classroomId}|${target(sk(c.name))}`;
    if (seenCourse.has(k)) courseClash.set(c.id, seenCourse.get(k)!);
    else seenCourse.set(k, c.id);
  }
  const planGroups = new Map<string, typeof plans>();
  for (const p of plans) {
    const k = `${p.classroomId}|${p.year}|${target(sk(p.subject))}`;
    (planGroups.get(k) ?? planGroups.set(k, []).get(k)!).push(p);
  }
  const planClash = [...planGroups.values()].filter((g) => g.length > 1);

  // ---- Birleşik adlı sorular
  const moves = combined.size
    ? (await prisma.questionItem.findMany({ where: { ownerId }, select: { id: true, subject: true, grade: true } }))
        .filter((q) => combined.has(sk(q.subject)))
        .map((q) => ({ ...q, to: S.pick(combined.get(sk(q.subject))!) }))
    : [];

  // ---- Rapor
  const fresh = subjectRows.filter((r) => !r.old).length + levelRows.filter((r) => !r.old).length;
  log(`Dersler (${subjectRows.length}, yeni ${subjectRows.filter((r) => !r.old).length}):`);
  for (const r of subjectRows)
    log(
      `  ${r.old ? " " : "+"} ${r.code.padEnd(6)} ${r.name.padEnd(26)} ${r.kind.padEnd(10)} ${r.inCourse ? "sınıfta açık" : "sınıfı yok  "} ${String(r.uses).padStart(5)} kayıt` +
        (r.variants.length ? `  (birleşen yazılış: ${r.variants.join(", ")})` : ""),
    );
  log(`Düzeyler (${levelRows.length}, yeni ${levelRows.filter((r) => !r.old).length}):`);
  for (const r of levelRows) log(`  ${r.old ? " " : "+"} ${r.code.padEnd(6)} ${r.name}` + (r.variants.length ? `  (birleşen yazılış: ${r.variants.join(", ")})` : ""));
  if (moves.length) {
    log(`Birleşik ders adı → ilk derse taşınan sorular (${moves.length}):`);
    for (const q of moves) log(`    ${q.id}  ${q.grade}  "${q.subject}" → "${q.to}"`);
  }
  for (const c of courses.filter((c) => courseClash.has(c.id)))
    log(`  ${c.classroom.name} sınıfında "${c.name}" başka bir sınıf dersiyle aynı derse düşüyor; ona katılır.`);
  for (const g of planClash) log(`  ${g[0].classroom.name} ${g[0].year}: aynı derse düşen ${g.length} yıllık plan (${g.map((p) => `"${p.subject}"`).join(", ")}) tek planda birleşir.`);

  if (!opts.apply) return { fresh, linked: 0 };

  // ---- 2) Yaz: önce aynı derse düşen sınıf dersleri ve planlar birleşir, sonra katalog, sonra bağlar
  for (const [dropId, keepId] of courseClash) await mergeCourseInto(prisma, keepId, dropId);
  const droppedPlans = new Set<string>();
  for (const g of planClash) {
    const { keptId } = await mergePlanGroup(prisma, g.map((p) => p.id));
    g.filter((p) => p.id !== keptId).forEach((p) => droppedPlans.add(p.id));
  }
  await prisma.$transaction([
    ...subjectRows.filter((r) => !r.old).map((r) => prisma.subject.create({ data: { ownerId, code: r.code, name: r.name, key: r.key, kind: r.kind } })),
    ...levelRows.filter((r) => !r.old).map((r) => prisma.level.create({ data: { ownerId, code: r.code, name: r.name, key: r.key, order: r.order } })),
  ]);
  const subj = new Map((await prisma.subject.findMany({ where: { ownerId } })).map((s) => [s.key, s]));
  const lvl = new Map((await prisma.level.findMany({ where: { ownerId } })).map((l) => [l.key, l]));
  const subjectOf = (name: string) => subj.get(target(sk(name)));
  const levelOf = (name: string) => (name.trim() ? lvl.get(lk(name)) : undefined);

  const ops = [];
  for (const q of qs) {
    const s = subjectOf(q.subject);
    if (!s) continue;
    const l = levelOf(q.grade);
    ops.push(
      prisma.questionItem.updateMany({
        where: { ownerId, subject: q.subject, grade: q.grade },
        data: { subject: s.name, subjectId: s.id, grade: l?.name ?? "", levelId: l?.id ?? null },
      }),
    );
  }
  for (const t of topics) {
    const s = subjectOf(t.subject);
    if (!s) continue;
    const l = levelOf(t.grade);
    ops.push(
      prisma.curriculumTopic.updateMany({
        where: { ownerId, subject: t.subject, grade: t.grade },
        data: { subject: s.name, subjectId: s.id, grade: l?.name ?? t.grade, levelId: l?.id ?? null },
      }),
    );
  }
  for (const h of hws) {
    const s = subjectOf(h.subject);
    if (!s) continue;
    ops.push(prisma.homework.updateMany({ where: { ownerId, subject: h.subject }, data: { subject: s.name, subjectId: s.id } }));
  }
  for (const p of plans.filter((p) => !droppedPlans.has(p.id))) {
    const s = subjectOf(p.subject);
    if (!s) continue;
    ops.push(prisma.lessonPlan.update({ where: { id: p.id }, data: { subject: s.name, subjectId: s.id } }));
  }
  for (const r of rooms) {
    const l = levelOf(r.level);
    ops.push(prisma.classroom.update({ where: { id: r.id }, data: { level: l?.name ?? "", levelId: l?.id ?? null } }));
  }
  // Sınıf dersi: önce bağı boşalt (sıra değişse de tekillik bozulmasın), sonra bağla; ad değişirse program satırları da
  ops.push(prisma.course.updateMany({ where: { ownerId }, data: { subjectId: null } }));
  for (const c of courses) {
    if (courseClash.has(c.id)) continue;
    const s = subjectOf(c.name);
    if (!s) continue;
    ops.push(prisma.course.update({ where: { id: c.id }, data: { name: s.name, subjectId: s.id } }));
    ops.push(prisma.scheduleSlot.updateMany({ where: { courseId: c.id, subject: { not: s.name } }, data: { subject: s.name } }));
  }
  await prisma.$transaction(ops);
  log(`  → yazıldı (${fresh} yeni katalog kaydı)`);
  return { fresh, linked: ops.length };
}
