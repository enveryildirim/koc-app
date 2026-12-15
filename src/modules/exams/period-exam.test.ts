import { describe, expect, it } from "vitest";
import { computeLayout } from "@/shared/omr/layout";
import { periodExamFormSpec } from "./form-code";
import {
  assignedSections, periodCourseAnswers, periodCourseComparison, periodCourseGrades, periodExamLayout, periodExamSummary, periodResultStatus,
  periodWrongAndBlank, sortPeriodCourses,
} from "./period-exam";

const math = { subjectId: "math", name: "Matematik 1", count: 10, keyA: "AAAAAAAAAA", keyB: "" };
const history = { subjectId: "history", name: "Tarih 3", count: 10, keyA: "BBBBBBBBBB", keyB: "" };
const physics = { subjectId: "physics", name: "Fizik 2", count: 10, keyA: "CCCCCCCCCC", keyB: "" };
const sections = [math, history, physics];
const students = [
  { id: "ali", name: "Ali", studentNo: "1", subjectIds: ["history", "math"] },
  { id: "ayse", name: "Ayşe", studentNo: "2", subjectIds: ["physics", "math", "biology"] },
  { id: "zeynep", name: "Zeynep", studentNo: "3", subjectIds: ["literature"] },
];

describe("kişisel kitapçık", () => {
  it("kayıt sırasından bağımsız olarak denemenin ders sırasını ve eksik soru setini çözer", () => {
    const participants = periodExamLayout(sections, ["math", "history", "physics", "biology"], students);
    expect(participants.map(({ subjectIds, questionCount, missing }) => ({ subjectIds, questionCount, missing }))).toEqual([
      { subjectIds: ["math", "history"], questionCount: 20, missing: [] },
      { subjectIds: ["math", "physics", "biology"], questionCount: 20, missing: ["biology"] },
      { subjectIds: [], questionCount: 0, missing: [] },
    ]);
    expect(assignedSections(sections, participants[1].subjectIds)).toEqual([math, physics]);
  });

  it("11. işareti basılan kitapçığa göre okur ve her dersi 100 üzerinden puanlar", () => {
    const answers = "AAAAAAAAB CCCCCC   *";
    const ali = periodCourseGrades(assignedSections(sections, students[0].subjectIds), answers, 0);
    const ayse = periodCourseGrades(assignedSections(sections, students[1].subjectIds), answers, 0);
    expect(ali?.map((r) => r.score)).toEqual([80, 0]);
    expect(ayse?.map((r) => [r.score, r.y, r.b])).toEqual([[80, 1, 1], [60, 1, 3]]);
  });

  it("optik formun soru numaralarını baloncuk konumlarını değiştirmeden kitapçıkla eşler", () => {
    const spec = periodExamFormSpec({ id: "exam", name: "Deneme", type: "PERIOD4" },
      { studentId: "ali", studentName: "Ali", studentNo: "1", assigned: [math, history] }, 3);
    const layout = computeLayout(spec);
    const regular = computeLayout({ ...spec, continuousNumbers: false });
    expect(layout.qLabels[10]?.text).toBe("11");
    expect(regular.qLabels[10]?.text).toBe("1");
    expect(layout.questions).toEqual(regular.questions);
  });

  it("sonucu olmayan kitapçığı, sıfır puanı ve iptal edilen dersi ayırt eder", () => {
    expect(periodCourseGrades([math], null, 0)).toBeNull();
    expect(periodCourseGrades([math], "          ", 0)?.[0]).toMatchObject({ b: 10, score: 0 });
    expect(periodCourseGrades([{ ...math, keyA: "??????????" }], "AAAAAAAAAA", 0)?.[0]).toMatchObject({ score: null });
  });

  it("sonuç filtreleri ve ders sıralaması 0 puanı, iptali ve bekleyen sonucu ayırır", () => {
    const cancelledPhysics = { ...physics, keyA: "??????????" };
    const subjectRows = [...sections, { subjectId: "biology", name: "Biyoloji 1" }]
      .map((section) => ({ id: section.subjectId, code: section.subjectId, name: section.name }));
    const rows = [
      { assigned: [math, history, cancelledPhysics], answers: `${"B".repeat(20)}${"C".repeat(10)}` },
      { assigned: [math], answers: null },
      { assigned: [], answers: null },
    ].map((p) => ({ ...p, questionCount: p.assigned.length * 10, grades: periodCourseGrades(p.assigned, p.answers, 0) }));
    const { courses } = periodExamSummary(subjectRows, [math, history, cancelledPhysics], rows);
    expect(rows.map(periodResultStatus)).toEqual(["recorded", "pending", "unassigned"]);
    expect(sortPeriodCourses([...courses].reverse(), "average").map(({ id }) => id)).toEqual(["math", "history", "biology", "physics"]);
    expect(sortPeriodCourses([...courses].reverse(), "pending").map(({ id }) => id)).toEqual(["math", "biology", "physics", "history"]);
    expect(courses.map(({ id }) => id)).toEqual(["math", "history", "physics", "biology"]);
  });

  it("ders cevapları öğrencinin kendi kitapçık sırasından alınır; yanlış ve boşlar basılmış numarayla listelenir", () => {
    const ali = { studentId: "ali", assigned: [math, { ...history, topics: ["", "Kaynak", ...Array(8).fill("")] }], answers: `${"A".repeat(10)}B C*BBBBBB` };
    const ayse = { studentId: "ayse", assigned: [history], answers: null };
    expect(periodCourseAnswers([ali, ayse], "history")).toEqual([{ studentId: "ali", answers: "B C*BBBBBB", booklet: "A" }]);
    expect(periodWrongAndBlank(ali.assigned, ali.answers)).toMatchObject([
      { course: "Tarih 3", number: 12, order: 2, status: "blank", expected: "B", topic: "Kaynak" },
      { number: 13, order: 3, status: "wrong", answer: "C" },
      { number: 14, order: 4, status: "wrong", answer: "*" },
    ]);
    expect(periodWrongAndBlank([{ ...math, keyA: "?AAAAAAAAA" }], " AAAAAAAAA")).toEqual([]);
  });

  it("iki deneme karşılaştırmasında fark yalnızca iki denemede de puanı olan öğrencilerle hesaplanır", () => {
    const subjects = [{ id: "math", code: "998", name: "Matematik 1" }];
    const graded = (studentId: string, answers: string | null) => ({ studentId, assigned: [math], answers, grades: periodCourseGrades([math], answers, 0) });
    const first = { subjects, participants: [graded("ali", "AAAAA     "), graded("ayse", "AAAAAAAAAA"), graded("can", null)] };
    const second = { subjects: [...subjects, { id: "history", code: "133", name: "Tarih 3" }],
      participants: [graded("ali", "AAAAAAA   "), graded("can", "AAAAAAAAAA")] };
    expect(periodCourseComparison(first, second)).toEqual([{
      id: "math", code: "998", name: "Matematik 1",
      first: { scored: 2, average: 75 }, second: { scored: 2, average: 85 }, common: 1, delta: 20,
    }]);
  });
});
