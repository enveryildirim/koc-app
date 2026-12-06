import { api, type Params } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { setExamCourse } from "@/modules/exams/server";

/** Denemeyi bir derse bağlar (hocanın sınavı). Gövde: { courseId } ya da { courseId: null } */
export const PUT = api<Params<{ id: string }>>(async (req, ctx) => {
  await setExamCourse(await ownerOrThrow(), (await ctx.params).id, await req.json());
});
