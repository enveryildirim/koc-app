import { foldName, levelKey, subjectKey } from "@/modules/catalog";
import { bankTopicKey, bankTopicName, pickByTopic, type Item, type SimilarMap } from "./bankExam";

type Topic = { key: string; name: string; planned: boolean; doneDate: string | null };
export type StudentExamCourse = { key: string; name: string; subject: string; grade: string; classes: string[]; topics: Topic[] };
export type StudentExamSetup = { id: string; name: string; courses: StudentExamCourse[] };

type Course = { classroomId: string; classroomName: string; name: string; level: string };
type Plan = { classroomId: string; subject: string; curriculumLevel: { name: string } | null; items: { topic: string; doneDate: string | null; curriculumTopicId?: string | null }[] };
type CurriculumTopic = { id?: string; subject: string; grade: string; topic: string };
const curriculumKey = (topic: CurriculumTopic) => topic.id ? `outcome:${topic.id}` : foldName(topic.topic);
const studentTopicKey = (q: Item) => q.curriculumTopicId ? bankTopicKey(q) : foldName(q.topic);

/** Aynı ders ve düzey farklı gruplarda varsa konuları tek derste birleştirir. */
export function studentExamCourses(courses: Course[], plans: Plan[], curriculum: CurriculumTopic[]) {
  const grouped = new Map<string, Omit<StudentExamCourse, "topics"> & { topics: Map<string, Topic> }>();
  for (const course of courses) {
    const subject = subjectKey(course.name);
    const plan = plans.find((p) => p.classroomId === course.classroomId && subjectKey(p.subject) === subject);
    const grade = plan?.curriculumLevel?.name || course.level;
    const level = levelKey(grade);
    const key = `${subject}|${level}`;
    const row = grouped.get(key) ?? { key, name: course.name, subject: course.name, grade, classes: [], topics: new Map<string, Topic>() };
    const curriculumRows = curriculum.filter((item) => level && levelKey(item.grade) === level && subjectKey(item.subject) === subject);
    if (!row.classes.includes(course.classroomName)) row.classes.push(course.classroomName);
    for (const item of plan?.items ?? []) {
      const folded = foldName(item.topic);
      const candidates = item.curriculumTopicId
        ? curriculumRows.filter((candidate) => candidate.id === item.curriculumTopicId)
        : curriculumRows.filter((candidate) => foldName(candidate.topic) === folded);
      const linked = candidates.length === 1 ? candidates[0] : undefined;
      const topicKey = linked ? curriculumKey(linked) : folded;
      const previous = row.topics.get(topicKey);
      const doneDate = [previous?.doneDate, item.doneDate].flatMap((value) => value ? [value] : []).sort()[0] ?? null;
      row.topics.set(topicKey, { key: topicKey, name: linked?.topic ?? previous?.name ?? item.topic, planned: true, doneDate });
    }
    grouped.set(key, row);
  }
  return [...grouped.values()].map((course) => {
    const key = subjectKey(course.subject);
    const level = levelKey(course.grade);
    for (const item of curriculum) {
      if (!level || levelKey(item.grade) !== level || subjectKey(item.subject) !== key) continue;
      const topicKey = curriculumKey(item);
      if (!course.topics.has(topicKey)) course.topics.set(topicKey, { key: topicKey, name: item.topic, planned: false, doneDate: null });
    }
    const multipleLevels = [...grouped.values()].some((other) => other.key !== course.key && subjectKey(other.subject) === key);
    const name = multipleLevels ? `${course.subject.slice(0, 40)} (${course.grade.slice(0, 16) || "Düzey yok"})` : course.subject;
    return { ...course, name, topics: [...course.topics.values()] };
  });
}

export function questionsForCourse(course: StudentExamCourse, items: Item[]) {
  const subject = subjectKey(course.subject);
  const level = levelKey(course.grade);
  return level ? items.filter((item) => subjectKey(item.subject) === subject && levelKey(item.grade) === level) : [];
}

export function studentTopicRows(course: StudentExamCourse, date: string, questions: Item[], selected: Set<string>, inSection: Set<string>) {
  const topics = new Map(course.topics.map((topic) => [topic.key, topic]));
  for (const question of questions) {
    const name = bankTopicName(question);
    const key = studentTopicKey(question);
    if (key && !topics.has(key)) topics.set(key, { key, name, planned: false, doneDate: null });
  }
  const counts = new Map<string, { available: number; added: number }>();
  for (const question of questions) {
    const key = studentTopicKey(question);
    const count = counts.get(key) ?? { available: 0, added: 0 };
    if (inSection.has(question.id)) count.added++;
    else if (!selected.has(question.id)) count.available++;
    counts.set(key, count);
  }
  return [...topics.values()].map((topic) => ({
    ...topic,
    done: !!date && !!topic.doneDate && topic.doneDate <= date,
    ...(counts.get(topic.key) ?? { available: 0, added: 0 }),
  }));
}

export type StudentTopicRow = ReturnType<typeof studentTopicRows>[number];

/** İşlenen konulara sırayla birer soru verir, havuz sınırına ulaşan konuyu atlar. */
export function distributeTaughtTopics(total: number, rows: StudentTopicRow[]) {
  const eligible = rows.filter((row) => row.done && row.available + row.added > 0);
  const counts: Record<string, number> = {};
  let left = total;
  for (let round = 0; left && eligible.some((row) => row.available + row.added > round); round++) {
    for (const row of eligible) {
      if (row.available + row.added <= round) continue;
      counts[row.key] = round + 1;
      if (--left === 0) break;
    }
  }
  return counts;
}

export function pickStudentTopics(rows: StudentTopicRow[], counts: Record<string, number>, questions: Item[], similar: SimilarMap, chosen: Set<string>) {
  // Havuzdaki eski konu yazılışları (ör. noktalama farkı) aynı satıra gelir.
  const eligible = questions.filter((q) => !chosen.has(q.id));
  const remaining = Object.fromEntries(rows.map((row) => [row.key, Math.max(0, (counts[row.key] ?? 0) - row.added)]));
  return pickByTopic(rows.map((row) => ({ key: row.key, topic: row.name })), remaining, eligible, similar, chosen, studentTopicKey);
}
