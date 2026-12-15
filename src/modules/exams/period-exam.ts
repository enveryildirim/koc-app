import { gradeExam, round2, totalQuestions, type ExamSection } from "./domain";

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
