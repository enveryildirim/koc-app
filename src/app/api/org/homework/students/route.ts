import { api } from "@/shared/http";
import { actorOrThrow } from "@/modules/identity/server";
import { homeworkCandidates } from "@/modules/homework/server";

/** Ödevin verilebileceği öğrenciler (`?class=&subject=`): formda öğrenci seçmek için. Öğretmen yalnızca kendi dersinde. */
export const GET = api(async (req) => {
  const a = await actorOrThrow();
  const q = new URL(req.url).searchParams;
  const students = await homeworkCandidates(a.ownerId, q.get("class") ?? "", q.get("subject") ?? "", { teacherId: a.role === "TEACHER" ? a.teacherId : undefined });
  return { students };
});
