import { placePromotedStudents } from "@/modules/enrollment/server";
import { accountOwnerOrThrow, requireCapability } from "@/modules/identity/server";
import { api } from "@/shared/http";

/** Kararı verilmiş öğrencileri yeni yılın gruplarına yerleştirir (yalnız kurum yöneticisi). body: { targetId, students: [{ id, classroomId }] } */
export const POST = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "levelPromotion");
  return placePromotedStudents(ownerId, await req.json());
});
