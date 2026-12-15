import { api, created } from "@/shared/http";
import { invalid } from "@/shared/errors";
import { actorOrThrow, requireCapability } from "@/modules/identity/server";
import { createHomework } from "@/modules/homework/server";
import { findPlanItem } from "@/modules/planning/server";

/**
 * Yeni ödev, ezber parçası ya da performans görevi (yeteneği açıksa): sınıfın tüm öğrencileri (ek üyeler dahil) için PENDING durum kaydı. Öğretmen yalnızca
 * kendi dersine. Plan satırı verildiyse aynı sınıfın planından olmalı; konu adı plandan alınır.
 */
export const POST = api(async (req) => {
  const a = await actorOrThrow();
  const body = await req.json();
  if (body && typeof body === "object" && body.kind === "PERFORMANCE_TASK") await requireCapability(a.ownerId, "performanceTasks");
  if (body && typeof body === "object" && typeof body.planItemId === "string" && body.planItemId) {
    const item = await findPlanItem(a.ownerId, body.planItemId);
    if (!item || item.classroomId !== body.classroomId) throw invalid("Plan konusu bu sınıfın planında bulunamadı.");
    body.planTopic = item.topic;
  } else if (body && typeof body === "object") {
    body.planTopic = "";
  }
  return created(await createHomework(a.ownerId, body, { teacherId: a.role === "TEACHER" ? a.teacherId : undefined }));
});
