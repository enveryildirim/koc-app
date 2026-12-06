import { api, type Params } from "@/shared/http";
import { invalid } from "@/shared/errors";
import { ownerOrThrow } from "@/modules/identity/server";
import { deleteClassroom, setClassroomMentor, updateClassroom } from "@/modules/enrollment/server";
import { findTeacher, removeClassroomSlots, sessionCountForClassroom } from "@/modules/schedule/server";
import { homeworkCountForClassroom } from "@/modules/homework/server";
import { planCountForClassroom } from "@/modules/planning/server";
import { assessmentCount } from "@/modules/assessment/server";

/** Gövde: { name?, level?, mentorId? } — mentorId: etüt mesulü rolündeki öğretmen ya da null. */
export const PATCH = api<Params<{ id: string }>>(async (req, ctx) => {
  const ownerId = await ownerOrThrow();
  const { id } = await ctx.params;
  const body = (await req.json()) as Record<string, unknown>;
  if (body.name !== undefined || body.level !== undefined) await updateClassroom(ownerId, id, body);
  if (body.mentorId !== undefined) {
    const mentorId = body.mentorId ? String(body.mentorId) : null;
    if (mentorId) {
      const t = await findTeacher(ownerId, mentorId);
      if (!t) throw invalid("Öğretmen bulunamadı.");
      if (t.role !== "MENTOR") throw invalid("Seçilen kişi etüt mesulü değil. Önce Personel sayfasından rolünü değiştirin.");
    }
    await setClassroomMentor(ownerId, id, mentorId);
  }
});

/** Geçmişi (yoklama, ödev, plan, değerlendirme) olan sınıf silinmez, arşivlenir. Dönen: { archived } */
export const DELETE = api<Params<{ id: string }>>(async (_req, ctx) => {
  const ownerId = await ownerOrThrow();
  const { id } = await ctx.params;
  const counts = await Promise.all([
    sessionCountForClassroom(ownerId, id),
    homeworkCountForClassroom(ownerId, id),
    planCountForClassroom(ownerId, id),
    assessmentCount(ownerId, { classroomId: id }),
  ]);
  const r = await deleteClassroom(ownerId, id, { keepHistory: counts.some((n) => n > 0) });
  if (r.archived) await removeClassroomSlots(ownerId, id);
  return r;
});
