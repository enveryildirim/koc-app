import { api, created } from "@/shared/http";
import { actorOrThrow } from "@/modules/identity/server";
import { addLessonTopic } from "@/modules/planning/server";

/** Derste işlenen konuyu adıyla ekler: planda varsa işlendi sayılır, yoksa plan dışı konu olur. Öğretmen yalnızca kendi dersinde. */
export const POST = api(async (req) => {
  const a = await actorOrThrow();
  return created(await addLessonTopic(a.ownerId, await req.json(), { teacherId: a.role === "TEACHER" ? a.teacherId : undefined }));
});
