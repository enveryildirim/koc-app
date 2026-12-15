import { gradeExam, round2, sectionResponses, totalQuestions, type ExamSection } from "./domain";

export function assignedSections(sections: ExamSection[], subjectIds: string[]) {
  const assigned = new Set(subjectIds);
  return sections.filter((section) => section.subjectId && assigned.has(section.subjectId));
}

export function periodExamLayout(sections: ExamSection[], scope: string[], students: { id: string; name: string; studentNo: string; subjectIds: string[] }[]) {
  const ready = new Set(sections.map((section) => section.subjectId));
  return students.map((student) => {
    const subjectIds = scope.filter((id) => student.subjectIds.includes(id));
    const included = assignedSections(sections, subjectIds);
    return {
      ...student, subjectIds,
      questionCount: totalQuestions(included),
      missing: subjectIds.filter((id) => !ready.has(id)),
    };
  });
}

export function periodCourseGrades(sections: ExamSection[], answers: string | null, wrongPer: number) {
  if (answers === null) return null;
  return gradeExam(sections, answers, "A", wrongPer).stats.map((stat, i) => {
    const section = sections[i];
    const scored = [...section.keyA].filter((key) => key !== "?" && key !== " ").length;
    return { ...stat, score: scored ? round2(Math.max(0, stat.net) * 100 / scored) : null };
  });
}

export function periodExamSummary(
  subjects: { id: string; code: string; name: string }[],
  sections: ExamSection[],
  participants: { assigned: ExamSection[]; grades: ReturnType<typeof periodCourseGrades> }[],
) {
  const counts = new Map(sections.map((section) => [section.subjectId, {
    questions: section.count, assigned: 0, received: 0, scored: 0, points: 0,
  }]));
  let booklets = 0;
  let results = 0;
  for (const participant of participants) {
    if (!participant.assigned.length) continue;
    booklets++;
    if (participant.grades !== null) results++;
    participant.assigned.forEach((section, index) => {
      const course = counts.get(section.subjectId);
      if (!course) return;
      course.assigned++;
      const grade = participant.grades?.[index];
      if (!grade) return;
      course.received++;
      if (grade.score === null) return;
      course.scored++;
      course.points += grade.score;
    });
  }
  return {
    booklets, results, withoutBooklet: participants.length - booklets,
    courses: subjects.map((subject) => {
      const count = counts.get(subject.id);
      return {
        ...subject, questions: count?.questions ?? 0, assigned: count?.assigned ?? 0,
        received: count?.received ?? 0, scored: count?.scored ?? 0,
        average: count?.scored ? round2(count.points / count.scored) : null,
      };
    }),
  };
}

export function periodResultStatus(participant: { questionCount: number; answers: string | null }): "unassigned" | "pending" | "recorded" {
  if (participant.questionCount === 0) return "unassigned";
  return participant.answers === null ? "pending" : "recorded";
}

export function sortPeriodCourses(courses: ReturnType<typeof periodExamSummary>["courses"], sort?: string) {
  if (sort === "average") return [...courses].sort((a, b) => (a.average ?? 101) - (b.average ?? 101));
  if (sort === "pending") return [...courses].sort((a, b) => (b.assigned - b.received) - (a.assigned - a.received));
  return courses;
}

type GradedParticipant = { studentId: string; assigned: ExamSection[]; answers: string | null; grades: ReturnType<typeof periodCourseGrades> };

/** Bir dersin soru analizi girdisi: dersi alıp sonucu kaydedilen öğrencilerin yalnızca o ders bölümündeki cevapları (A sırası). */
export function periodCourseAnswers(participants: Omit<GradedParticipant, "grades">[], subjectId: string) {
  return participants.flatMap((participant) => {
    if (participant.answers === null) return [];
    let offset = 0;
    for (const section of participant.assigned) {
      if (section.subjectId === subjectId) return [{ studentId: participant.studentId, answers: participant.answers.slice(offset, offset + section.count), booklet: "A" }];
      offset += section.count;
    }
    return [];
  });
}

/**
 * Karnedeki yanlış ve boş sorular. `number` öğrencinin basılmış kitapçığındaki numaradır (kendi dersleri üzerinden sürer);
 * `order` ders setindeki sıradır. İptal edilen soru listelenmez, çift işaret yanlış sayılır.
 */
export function periodWrongAndBlank(assigned: ExamSection[], answers: string) {
  const rows: { subjectId?: string; course: string; number: number; order: number; answer: string; expected: string; status: "wrong" | "blank"; topic: string; itemId?: string }[] = [];
  let offset = 0;
  for (const section of assigned) {
    sectionResponses(section, "A", answers, offset).forEach((response, index) => {
      if (response.status !== "wrong" && response.status !== "blank") return;
      rows.push({
        subjectId: section.subjectId, course: section.name, number: offset + index + 1, order: index + 1,
        answer: response.answer, expected: response.expected, status: response.status, topic: section.topics?.[index] ?? "", itemId: section.items?.[index],
      });
    });
    offset += section.count;
  }
  return rows;
}

function scoresBySubject(participants: GradedParticipant[]) {
  const bySubject = new Map<string, Map<string, number>>();
  for (const participant of participants) {
    participant.assigned.forEach((section, index) => {
      const score = participant.grades?.[index]?.score;
      if (!section.subjectId || score === null || score === undefined) return;
      const scores = bySubject.get(section.subjectId) ?? new Map<string, number>();
      scores.set(participant.studentId, score);
      bySubject.set(section.subjectId, scores);
    });
  }
  return bySubject;
}

const mean = (values: number[]) => values.length ? round2(values.reduce((sum, value) => sum + value, 0) / values.length) : null;

/**
 * İki dönem denemesinde aynı dersin (aynı katalog dersi) karşılaştırması. Her denemenin ortalaması kendi puanlanan öğrencileriyle;
 * gelişim farkı yalnızca iki denemede de puanı olan öğrencilerle hesaplanır. Yalnızca iki denemede de bulunan dersler döner.
 */
export function periodCourseComparison(
  first: { subjects: { id: string; code: string; name: string }[]; participants: GradedParticipant[] },
  second: { subjects: { id: string; code: string; name: string }[]; participants: GradedParticipant[] },
) {
  const before = scoresBySubject(first.participants);
  const after = scoresBySubject(second.participants);
  const shared = second.subjects.filter((subject) => first.subjects.some(({ id }) => id === subject.id));
  return shared.map((subject) => {
    const a = before.get(subject.id) ?? new Map<string, number>();
    const b = after.get(subject.id) ?? new Map<string, number>();
    const common = [...b.keys()].filter((id) => a.has(id));
    return {
      ...subject,
      first: { scored: a.size, average: mean([...a.values()]) },
      second: { scored: b.size, average: mean([...b.values()]) },
      common: common.length,
      delta: mean(common.map((id) => (b.get(id) ?? 0) - (a.get(id) ?? 0))),
    };
  });
}
