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
