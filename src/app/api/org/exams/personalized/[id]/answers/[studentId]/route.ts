import { savePeriodExamAnswers, savePeriodExamScans } from "@/modules/exams/server";
import { ownerOrThrow } from "@/modules/identity/server";
import { api, type Params } from "@/shared/http";

export const PUT = api<Params<{ id: string; studentId: string }>>(async (req, { params }) => {
  const ownerId = await ownerOrThrow();
  const { id, studentId } = await params;
  return savePeriodExamAnswers(ownerId, id, studentId, await req.json());
});

export const POST = api<Params<{ id: string; studentId: string }>>(async (req, { params }) => {
  const ownerId = await ownerOrThrow();
  const { id, studentId } = await params;
  return savePeriodExamScans(ownerId, id, studentId, await req.json());
});
