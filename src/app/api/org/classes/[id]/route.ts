import { api, type Params } from "@/shared/http";
import { invalid } from "@/shared/errors";
import { accountOwnerOrThrow, ownerOrThrow } from "@/modules/identity/server";
import { parseMentorInput, setClassroomMentor, updateClassroom } from "@/modules/enrollment/server";
import { findTeacher } from "@/modules/schedule/server";
import { removeClassroom } from "@/modules/school-administration/server";

/** Gövde: { name?, level?, mentorId? } — mentorId: etüt mesulü rolündeki öğretmen ya da null; yalnız kurum yöneticisi değiştirir. */
export const PATCH = api<Params<{ id: string }>>(async (req, ctx) => {
  const ownerId = await ownerOrThrow();
  const { id } = await ctx.params;
  const body = (await req.json()) as Record<string, unknown>;
  const mentorId = parseMentorInput(body);
  if (mentorId !== undefined) await accountOwnerOrThrow(); // Personel'deki toplu atamayla (teachers/[id]/classes) aynı yetki
  if (body.name !== undefined || body.level !== undefined) await updateClassroom(ownerId, id, body);
  if (mentorId !== undefined) {
    if (mentorId) {
      const t = await findTeacher(ownerId, mentorId);
      if (!t) throw invalid("Öğretmen bulunamadı.");
      if (t.role !== "MENTOR") throw invalid("Seçilen kişi etüt mesulü değil. Önce Personel sayfasından rolünü değiştirin.");
    }
    await setClassroomMentor(ownerId, id, mentorId);
  }
});

/** Geçmişi (yoklama, ödev, plan, değerlendirme, takvim etkinliği) olan sınıf silinmez, arşivlenir. Dönen: { archived } */
export const DELETE = api<Params<{ id: string }>>(async (_req, ctx) => {
  return removeClassroom(await ownerOrThrow(), (await ctx.params).id);
});
