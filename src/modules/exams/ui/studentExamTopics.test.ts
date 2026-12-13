import { describe, expect, it } from "vitest";
import { bankTopicKey, pickByTopic, type Item } from "./bankExam";
import { distributeTaughtTopics, pickStudentTopics, questionsForCourse, studentExamCourses, studentTopicRows } from "./studentExamTopics";

const main = { classroomId: "main", classroomName: "8-A", name: "Matematik", level: "8" };
const extra = { ...main, classroomId: "extra", classroomName: "Etüt grubu" };
const plans = [
  { classroomId: "main", subject: "Matematik", curriculumLevel: null, items: [{ topic: "Üslü İfadeler", doneDate: "2026-11-20" }, { topic: "Eşitsizlikler", doneDate: null }] },
  { classroomId: "extra", subject: "Temel Matematik", curriculumLevel: null, items: [{ topic: "Üslü ifadeler", doneDate: "2026-11-10" }, { topic: "Kareköklü İfadeler", doneDate: "2026-12-15" }] },
];
const curriculum = [
  { subject: "Matematik", grade: "8. sınıf", topic: "Geometri" },
  { subject: "Matematik", grade: "9", topic: "Fonksiyonlar" },
];

function question(id: string, topic: string, grade = "8"): Item {
  return { id, topic, grade, subject: "Matematik", difficulty: 2, answer: "A", type: "MC", optionCount: null, selectionOnly: false, hasImage: false, uses: 0, classIds: [] };
}

describe("öğrenciye özel denemede konu seçimi", () => {
  it("ana sınıf ve gruptaki aynı düzeyi birleştirir, deneme tarihine göre işlenen konuları ayırır", () => {
    const [course] = studentExamCourses([main, extra], plans, curriculum);
    const topics = studentTopicRows(course, "2026-12-08", [], new Set(), new Set());
    expect(course.classes).toEqual(["8-A", "Etüt grubu"]);
    expect(topics.map(({ name, done }) => [name, done])).toEqual([
      ["Üslü İfadeler", true], ["Eşitsizlikler", false], ["Kareköklü İfadeler", false], ["Geometri", false],
    ]);
    expect(topics[0].doneDate).toBe("2026-11-10");
    expect(topics[3].planned).toBe(false);
  });

  it("planın müfredat düzeyini öne alır ve aynı dersin farklı düzeylerini ayrı tutar", () => {
    const courses = studentExamCourses([main, extra], [{ ...plans[1], curriculumLevel: { name: "LGS" } }], curriculum);
    expect(courses.map(({ name, grade }) => [name, grade])).toEqual([["Matematik (8)", "8"], ["Matematik (LGS)", "LGS"]]);
  });

  it("sayıyı işlenen konuların kapasitesi içinde dağıtır ve önceden seçilen soruyu tekrar eklemez", () => {
    const [course] = studentExamCourses([main, extra], plans, curriculum);
    const questions = questionsForCourse(course, [
      question("added", "Üslü İfadeler"), question("new", "Üslü-ifadeler"), question("upcoming", "Eşitsizlikler"), question("wrong-grade", "Üslü İfadeler", "9"),
    ]);
    const chosen = new Set(["added"]);
    const rows = studentTopicRows(course, "2026-12-08", questions, chosen, chosen);
    const counts = distributeTaughtTopics(4, rows);
    expect(counts).toEqual({ "uslu ifadeler": 2 });
    expect(pickStudentTopics(rows, counts, questions, {}, chosen)).toEqual({ picked: ["new"], short: [] });
    expect(pickStudentTopics(rows, { "uslu ifadeler": 3 }, questions, {}, chosen)).toEqual({ picked: ["new"], short: ["Üslü İfadeler için 2 istendi, 1 uygun soru bulundu"] });
    expect(pickStudentTopics(rows, { esitsizlikler: 1 }, questions, {}, chosen).picked).toEqual(["upcoming"]);
  });

  it("farklı yazılmış soru ve plan konularını kazanım kimliğiyle bir arada seçer", () => {
    const outcome = { id: "powers", subject: "Matematik", grade: "8", topic: "Üslü İfadeler" };
    const planned = [{ ...plans[0], items: [{ topic: "Plan başlığı", curriculumTopicId: outcome.id, doneDate: "2026-11-20" }] }];
    const [course] = studentExamCourses([main], planned, [outcome]);
    const linked = [
      { ...question("first", "Tam sayının kuvveti"), curriculumTopicId: outcome.id, curriculumTopicName: outcome.topic },
      { ...question("second", "Üslü sayılar"), curriculumTopicId: outcome.id, curriculumTopicName: outcome.topic },
    ];
    const bank = [...linked, question("unlinked", outcome.topic)];
    const key = bankTopicKey(linked[0]);
    const rows = studentTopicRows(course, "2026-12-08", bank, new Set(), new Set());
    expect(rows.find((row) => row.key === key)).toMatchObject({ name: outcome.topic, available: 2, done: true });
    expect(pickStudentTopics(rows, { [key]: 2 }, bank, {}, new Set()).picked.sort()).toEqual(["first", "second"]);
    expect(pickByTopic([{ key, topic: outcome.topic }], { [key]: 3 }, bank, {}, new Set())).toMatchObject({
      short: ["Üslü İfadeler için 3 istendi, 2 uygun soru bulundu"],
    });
  });
});
