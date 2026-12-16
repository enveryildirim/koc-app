/**
 * Müfredat takibi: bir (ders, sınıf) setinin her konusu için yıllık plandaki ilerleme, soru havuzundaki
 * soru sayısı ve denemelerdeki başarı. Planlama, soru havuzu ve deneme tablolarını yalnızca okur.
 */
import { prisma } from "@/shared/db";
import { REPORTED_EXAM } from "@/modules/exams/server";
import { activeAcademicYear } from "@/modules/enrollment/server";
import { endOfDay, startOfDay, ymd } from "@/shared/date";
import { parseSections, sectionIsSubject, topicStats } from "@/modules/exams";
import { mondayOf, schoolYearOf, topicMatches } from "@/modules/planning";
import { gradeScope, topicKey } from "@/modules/curriculum";

export type TopicTracking = {
  id: string;
  unit: string;
  topic: string;
  code: string;
  outcome: string;
  weeks: number;
  /** Bu eğitim yılında konuyu planında bulunduran sınıflar, konuyu işlemiş olanlar ve planlanan haftası geçtiği halde işlemeyenler */
  plan: { planned: number; done: number; late: number };
  /** Konuya bağlı sözlü / yazılı değerlendirmeler (bütün sınıflar): sayı ve öğrenci ortalaması (%) */
  assess: { count: number; avg: number | null };
  /** Soru havuzundaki soru sayısı */
  bank: number;
  /** Denemelerdeki soru sayısı, cevap sayısı ve doğru oranı (null = denemede sorulmamış) */
  exam: { questions: number; total: number; rate: number | null };
};

export async function curriculumTracking(ownerId: string, subject: string, grade: string) {
  const scope = gradeScope(grade);
  const working = await activeAcademicYear(ownerId);
  const year = working?.year ?? schoolYearOf(ymd());
  const [topics, plans, items, exams] = await Promise.all([
    prisma.curriculumTopic.findMany({ where: { ownerId, subject, grade }, orderBy: { order: "asc" } }),
    prisma.lessonPlan.findMany({
      where: { ownerId, year },
      select: {
        id: true,
        subjectId: true,
        curriculumLevelId: true,
        classroomId: true,
        classroom: { select: { name: true, level: true } },
        items: { select: { id: true, topic: true, doneDate: true, endWeek: true, curriculumTopicId: true } },
      },
    }),
    prisma.questionItem.findMany({
      where: { ownerId }, select: { id: true, subjectId: true, topic: true, grade: true, curriculumTopicId: true },
    }),
    scope.examTypes.length
      ? prisma.exam.findMany({
          where: { ownerId, ...REPORTED_EXAM, date: working ? { gte: startOfDay(working.startsOn), lte: endOfDay(working.endsOn) } : undefined, type: { in: scope.examTypes }, results: { some: {} } },
          select: { sections: true, results: { select: { answers: true, booklet: true } } },
        })
      : Promise.resolve([]),
  ]);

  const subjectId = topics[0]?.subjectId ?? null;
  const levelId = topics[0]?.levelId ?? null;
  const subjectPlans = subjectId ? plans.filter((p) => p.subjectId === subjectId &&
    (p.curriculumLevelId ? p.curriculumLevelId === levelId : scope.levels.includes(p.classroom.level))) : [];
  const thisWeek = mondayOf(ymd());
  const ids = new Set(topics.map((t) => t.id));
  const matchName = (name: string) => {
    if (!name.trim()) return null;
    const exact = topics.filter((t) => topicKey(name) === topicKey(t.topic));
    const candidates = exact.length ? exact : topics.filter((t) => topicMatches(name, t.topic));
    return candidates.length === 1 ? candidates[0].id : null;
  };
  const planTopic = (plan: typeof subjectPlans[number], item: typeof subjectPlans[number]["items"][number]) =>
    item.curriculumTopicId ?? (plan.curriculumLevelId || plan.items.some((i) => i.curriculumTopicId) ? null : matchName(item.topic));
  const itemTopic = new Map(subjectPlans.flatMap((p) => p.items.flatMap((i) => {
    const id = planTopic(p, i);
    return id && ids.has(id) ? [[i.id, id] as const] : [];
  })));
  const assessments = itemTopic.size
    ? await prisma.assessment.findMany({ where: { ownerId, planItemId: { in: [...itemTopic.keys()] } }, select: { planItemId: true, scores: { select: { percent: true } } } })
    : [];
  const bankItems = items.filter((q) => q.curriculumTopicId ? ids.has(q.curriculumTopicId)
    : q.topic && subjectId && q.subjectId === subjectId && (!q.grade || scope.grades.includes(q.grade)));
  const bankTopic = (item: typeof items[number]) => item.curriculumTopicId ?? matchName(item.topic);
  const bankById = new Map(items.map((q) => [q.id, q]));
  const examStats = exams.flatMap((e) => {
    const sections = parseSections(e.sections).map((s) => ({
      ...s,
      topics: Array.from({ length: s.count }, (_, i) => s.topics?.[i] || bankById.get(s.items?.[i] ?? "")?.topic || ""),
      outcomeIds: s.outcomeIds ?? s.items?.map((id) => bankById.get(id)?.curriculumTopicId ?? null),
    }));
    // Bu derse ait bölümler: kimlik varsa kimlikle, yoksa adla (bölüm anahtarı, GLOSSARY.md)
    const own = new Set(sections.filter((s) => sectionIsSubject(s, { id: subjectId, name: subject })).map((s) => s.name));
    return topicStats(sections, e.results, { byOutcome: true })
      .filter((stat) => own.has(stat.section) && (!stat.outcomeId || ids.has(stat.outcomeId)))
      .map((stat) => ({ ...stat, topicId: stat.outcomeId ?? matchName(stat.topic) }));
  });

  const rows: TopicTracking[] = topics.map((t) => {
    let planned = 0;
    let done = 0;
    let late = 0;
    for (const p of subjectPlans) {
      const matched = p.items.filter((i) => itemTopic.get(i.id) === t.id);
      if (!matched.length) continue;
      planned++;
      if (matched.every((i) => i.doneDate)) done++;
      else if (matched.some((i) => !i.doneDate && i.endWeek < thisWeek)) late++;
    }
    // Sorgu planItemId'si itemTopic anahtarlarında olanları getirir; boş planItemId burada eşleşmez
    const ofTopic = assessments.filter((a) => a.planItemId !== null && itemTopic.get(a.planItemId) === t.id);
    const pct = ofTopic.flatMap((a) => a.scores.map((s) => s.percent).filter((x): x is number => x !== null));
    const count = ofTopic.length;
    const ex = examStats.filter((s) => s.topicId === t.id);
    const total = ex.reduce((a, s) => a + s.total, 0);
    const correct = ex.reduce((a, s) => a + s.correct, 0);
    return {
      id: t.id,
      unit: t.unit,
      topic: t.topic,
      code: t.code,
      outcome: t.outcome,
      weeks: t.weeks,
      plan: { planned, done, late },
      assess: { count, avg: pct.length ? Math.round(pct.reduce((a, b) => a + b, 0) / pct.length) : null },
      bank: bankItems.filter((q) => bankTopic(q) === t.id).length,
      exam: { questions: ex.reduce((a, s) => a + s.questions, 0), total, rate: total ? Math.round((correct / total) * 100) : null },
    };
  });

  const count = (names: string[]) => {
    const m = new Map<string, number>();
    for (const n of names) m.set(n, (m.get(n) ?? 0) + 1);
    return [...m.entries()].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
  };
  const unmatched = {
    plan: count(subjectPlans.flatMap((p) => p.items.filter((i) => !itemTopic.has(i.id) && !i.curriculumTopicId).map((i) => i.topic))),
    bank: count(bankItems.filter((q) => !bankTopic(q)).map((q) => q.topic)),
    exam: count(examStats.filter((s) => !s.topicId).map((s) => s.topic)),
  };

  const classPlans = subjectPlans
    .map((p) => {
      const linked = p.items.filter((i) => itemTopic.has(i.id));
      return {
        planId: p.id,
        classroomId: p.classroomId,
        classroom: p.classroom.name,
        done: linked.filter((i) => i.doneDate).length,
        late: linked.filter((i) => !i.doneDate && i.endWeek < thisWeek).length,
        linked: linked.length,
        total: p.items.length,
      };
    })
    .sort((a, b) => a.classroom.localeCompare(b.classroom, "tr", { numeric: true }));
  const otherPlans = plans.filter((p) => subjectId && p.subjectId === subjectId && p.curriculumLevelId && p.curriculumLevelId !== levelId)
    .map((p) => ({ id: p.id, classroomId: p.classroomId }));

  return { rows, classes: subjectPlans.length, classPlans, otherPlans, examCount: exams.length, unmatched };
}
