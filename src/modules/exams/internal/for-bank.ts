import { prisma } from "@/shared/db";
import { classroomsOf, studentHomeClassrooms } from "@/modules/enrollment/server";
import { listCourses } from "@/modules/schedule/server";
import type { BankUsage } from "@/modules/question-bank";
import { choicesFor, parseSections } from "../domain";
import { assignedSections } from "../period-exam";
import { ITEM_FLAGS, ITEM_RULES, itemAnalysis } from "../items";

/** Ölçülen doğru oranından zorluk: %70 ve üstü kolay, %40–69 orta, altı zor. */
const measuredDifficulty = (p: number) => (p >= 70 ? 1 : p >= 40 ? 2 : 3);

/**
 * Havuz sorularının kullanım geçmişi — saklanmaz, her seferinde denemelerden hesaplanır (silinen deneme sayılmaz).
 *
 * - Kullanım: sorunun girdiği sınav ve çalışma kağıtları (`sections[].items`).
 * - Gören sınıf: derse bağlı sınavda dersin sınıfı; ayrıca sonucu olan öğrencilerin ana sınıfları.
 *   Derse bağlı olmayan çalışma kağıdının kime dağıtıldığı bilinmez; sınıf eklemez.
 * - Doğru oranı ve uyarı: sonucu okunmuş sınavlarda madde analizinden (`itemAnalysis`); öğrenci sayısıyla ağırlıklı.
 *   Uyarı sonucu olan en son sınavdan; ayırt edicilik uyarıları ITEM_RULES.minN öğrenciden sonra.
 *   Ölçülen zorluk yalnızca ITEM_RULES.minN öğrenciden sonra verilir.
 * - `except`: bu deneme sayılmaz (düzenlenen denemeden çıkarılan sorular "kullanıldı / sınıf gördü" diye gizlenmesin).
 */
export async function bankUsage(ownerId: string, except?: string) {
  const exams = (
    await prisma.exam.findMany({
      where: { ownerId, ...(except ? { id: { not: except } } : {}) },
      orderBy: { date: "desc" },
      select: { id: true, name: true, date: true, type: true, purpose: true, sections: true, courseId: true, targetStudentId: true,
        personalization: { select: { participants: {
          where: { answers: { not: null }, student: { ownerId } },
          select: { studentId: true, answers: true, subjectIds: true },
        } } },
      },
    })
  )
    .map((e) => ({ ...e, secs: parseSections(e.sections) }))
    .filter((e) => e.secs.some((s) => s.items?.length));

  const empty = { usage: {} as Record<string, BankUsage>, classes: [] as { id: string; name: string }[] };
  if (!exams.length) return { ...empty, classes: (await classroomsOf(ownerId)).map((c) => ({ id: c.id, name: c.name })) };

  const [results, homes, courses, rooms] = await Promise.all([
    prisma.examResult.findMany({ where: { examId: { in: exams.map((e) => e.id) } }, select: { examId: true, studentId: true, answers: true, booklet: true } }),
    studentHomeClassrooms(ownerId),
    listCourses(ownerId),
    classroomsOf(ownerId),
  ]);
  const roomName = new Map(rooms.map((r) => [r.id, r.name]));
  const courseRoom = new Map(courses.map((c) => [c.id, c.classroomId]));
  const byExam = new Map<string, typeof results>();
  for (const r of results) byExam.set(r.examId, [...(byExam.get(r.examId) ?? []), r]);

  type Acc = BankUsage & { correct: number; flagAt: string | null };
  const acc = new Map<string, Acc>();
  const get = (id: string) => {
    let a = acc.get(id);
    if (!a) acc.set(id, (a = { uses: [], exams: 0, worksheets: 0, last: null, n: 0, p: null, measured: null, flag: null, classIds: [], correct: 0, flagAt: null }));
    return a;
  };

  for (const e of exams) {
    const worksheet = e.purpose === "WORKSHEET";
    const rs = byExam.get(e.id) ?? [];
    const classIds = new Set<string>();
    const cr = e.courseId ? courseRoom.get(e.courseId) : undefined;
    if (cr) classIds.add(cr);
    for (const r of rs) {
      const h = homes.get(r.studentId);
      if (h && !e.targetStudentId) classIds.add(h);
    }
    const classes = [...classIds].map((id) => roomName.get(id) ?? "").filter(Boolean).sort((a, b) => a.localeCompare(b, "tr"));
    // Kişisel kitapçıkta bir dersin cevapları öğrencinin basılan soru sırasından alınır.
    const sectionResults = new Map<string, { studentId: string; answers: string; booklet: "A" }[]>();
    for (const participant of e.personalization?.participants ?? []) {
      const assigned = assignedSections(e.secs, JSON.parse(participant.subjectIds) as string[]);
      let offset = 0;
      for (const section of assigned) {
        if (!section.subjectId || participant.answers === null) continue;
        const rows = sectionResults.get(section.subjectId) ?? [];
        rows.push({ studentId: participant.studentId, answers: participant.answers.slice(offset, offset + section.count), booklet: "A" });
        sectionResults.set(section.subjectId, rows);
        offset += section.count;
      }
    }
    const stats = !worksheet && rs.length ? itemAnalysis(e.secs, rs, choicesFor(e.type)).items : [];
    const date = e.date.toISOString();
    let k = 0;
    for (const s of e.secs) {
      const assigned = s.subjectId ? sectionResults.get(s.subjectId) ?? [] : [];
      const sectionStats = assigned.length ? itemAnalysis([s], assigned, choicesFor(e.type)).items : [];
      const usedClasses = e.personalization ? classesOfSection(assigned, homes, roomName) : { names: classes, ids: classIds };
      const items = s.items?.length === s.count ? s.items : [];
      for (let i = 0; i < s.count; i++, k++) {
        const id = items[i];
        if (!id) continue;
        const st = e.personalization ? sectionStats[i] : stats[k];
        const n = st?.n ?? 0;
        // Anahtar uyarısı az öğrenciyle de anlamlı; ayırt edicilik uyarıları ancak yeterli öğrenciyle
        const flag = st?.flag && (st.flag === "KEY" || n >= ITEM_RULES.minN) ? ITEM_FLAGS[st.flag] : null;
        const a = get(id);
        a.uses.push({ examId: e.id, name: e.name, date, worksheet, classes: usedClasses.names, n, p: st && n ? st.p : null, flag });
        if (worksheet) a.worksheets++;
        else a.exams++;
        if (!a.last || date > a.last) a.last = date;
        if (st && n) {
          a.n += n;
          a.correct += (st.p * n) / 100;
        }
        // Uyarı: sonucu olan en son sınavınki (sonra düzgün çalıştıysa eski uyarı kalmaz)
        if (n && (!a.flagAt || date > a.flagAt)) {
          a.flag = flag;
          a.flagAt = date;
        }
        for (const c of usedClasses.ids) if (!a.classIds.includes(c)) a.classIds.push(c);
      }
    }
  }

  const usage: Record<string, BankUsage> = {};
  for (const [id, a] of acc) {
    const { correct, flagAt, ...u } = a;
    void flagAt;
    const p = u.n ? Math.round((correct * 100) / u.n) : null;
    usage[id] = { ...u, p, measured: p !== null && u.n >= ITEM_RULES.minN ? measuredDifficulty(p) : null };
  }
  return { usage, classes: rooms.map((r) => ({ id: r.id, name: r.name })) };
}

function classesOfSection(rows: { studentId: string }[], homes: Map<string, string | null>, names: Map<string, string>) {
  const ids = new Set(rows.flatMap((row) => homes.get(row.studentId) ?? []));
  return { ids, names: [...ids].flatMap((id) => names.get(id) ?? []).sort((a, b) => a.localeCompare(b, "tr")) };
}
