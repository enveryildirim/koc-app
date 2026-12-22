import { beforeEach, describe, expect, it, vi } from "vitest";
import { agentUpdate } from "./agent-work";

const db = vi.hoisted(() => ({ questionItem: { findMany: vi.fn(), updateMany: vi.fn() }, $transaction: vi.fn() }));
vi.mock("@/shared/db", () => ({ prisma: db }));
vi.mock("@/shared/storage", () => ({ getFile: vi.fn() }));
vi.mock("@/modules/curriculum/server", () => ({ curriculumOutcomes: vi.fn() }));
vi.mock("./items", () => ({ canonizer: vi.fn(), cleanExplanation: vi.fn(), NO_ANSWER: {}, searchOf: vi.fn() }));

const beforeTeacherEdit = {
  id: "question", type: "TF", content: "", transcript: "", imageKey: "", answer: "", explanation: "",
  topic: "", level: "", subject: "Matematik", grade: "5", text: "", sourceNote: "", agentNote: "",
  curriculumTopicId: null, transcriptBy: "", agentFilled: "",
};

describe("MCP question maintenance", () => {
  beforeEach(() => vi.resetAllMocks());

  it("rejects duplicate edits before accessing the bank", async () => {
    await expect(agentUpdate("school", [{ id: "question", answer: "D" }, { id: "question", answer: "Y" }]))
      .rejects.toMatchObject({ kind: "invalid" });
    expect(db.questionItem.findMany).not.toHaveBeenCalled();
  });

  it("fails the batch if the question changed since it was read", async () => {
    db.questionItem.findMany.mockResolvedValue([beforeTeacherEdit]);
    db.questionItem.updateMany.mockResolvedValue({ count: 0 });
    db.$transaction.mockImplementation((write: (tx: typeof db) => unknown) => write(db));

    await expect(agentUpdate("school", [{ id: "question", answer: "D" }])).rejects.toMatchObject({ kind: "conflict" });
    expect(db.questionItem.updateMany).toHaveBeenCalledWith({
      where: { ...beforeTeacherEdit, ownerId: "school", archivedAt: null, withdrawnByAuthorAt: null },
      data: { answer: "D", answerBy: "agent", needsReview: true, agentFilled: "answer" },
    });
  });
});
