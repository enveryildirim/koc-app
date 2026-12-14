import { correctPeriodExamKey } from "@/modules/exams/server";
import { accountOwnerOrThrow } from "@/modules/identity/server";
import { api, type Params } from "@/shared/http";

export const PATCH = api<Params<{ id: string }>>(async (req, { params }) => {
  const ownerId = await accountOwnerOrThrow();
  return correctPeriodExamKey(ownerId, (await params).id, await req.json());
});
