import { describe, expect, it, vi } from "vitest";
import { encodeFormCode } from "@/shared/omr/form-code";
import { examScanCode } from "../form-code";
import { saveScannedResults } from "./scan-results";

const { listStudents, getExam, examResult } = vi.hoisted(() => ({
  listStudents: vi.fn(),
  getExam: vi.fn(),
  examResult: { findMany: vi.fn(), create: vi.fn() },
}));

vi.mock("@/modules/enrollment/server", () => ({ listStudents }));
vi.mock("@/shared/db", () => ({
  prisma: { $transaction: (run: (tx: { examResult: typeof examResult }) => unknown) => run({ examResult }) },
}));
vi.mock("./exams", () => ({ getExam }));
vi.mock("./results", () => ({ examResultData: () => ({ answers: "A" }), marksToAnswers: () => "A" }));

describe("optik form kaydı", () => {
  it("yanlış ve eski düzen kodlarını reddeder, eşleşen ve kodsuz baskıları kaydeder", async () => {
    const exam = { id: "exam", purpose: "EXAM", type: "LGS", letters: ["A"], secs: [{ name: "Türkçe", count: 1, keyA: "A", keyB: "" }] };
    getExam.mockResolvedValue(exam);
    listStudents.mockResolvedValue([{ id: "first", studentNo: "1" }, { id: "second", studentNo: "2" }]);
    examResult.findMany.mockResolvedValue([]);
    examResult.create.mockResolvedValue({ id: "saved", booklet: "A", answers: "A", source: "OMR" });

    const row = { booklet: "A", answers: [[0]], studentNo: "1" };
    const expected = examScanCode(exam);
    const stale = examScanCode({ ...exam, secs: [{ ...exam.secs[0], count: 2 }] });
    const { outcomes } = await saveScannedResults("owner", exam.id, { sheets: [
      { ...row, key: "foreign", paperCode: encodeFormCode(examScanCode({ ...exam, id: "foreign" }), "g") },
      { ...row, key: "stale", paperCode: encodeFormCode(stale, "g") },
      { ...row, key: "correct", paperCode: encodeFormCode(expected, "g") },
      { ...row, key: "legacy", studentNo: "2" },
    ] });

    expect(outcomes.map(({ key, status }) => [key, status])).toEqual([
      ["foreign", "form"], ["stale", "form"], ["correct", "saved"], ["legacy", "saved"],
    ]);
    expect(examResult.create.mock.calls.map(([input]) => input.data.studentId)).toEqual(["first", "second"]);
  });
});
