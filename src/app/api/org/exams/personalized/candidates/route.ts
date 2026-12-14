import { periodExamCandidates } from "@/modules/exams/server";
import { ownerOrThrow } from "@/modules/identity/server";
import { api } from "@/shared/http";

export const GET = api(async (req) => periodExamCandidates(await ownerOrThrow(), Object.fromEntries(new URL(req.url).searchParams)));
