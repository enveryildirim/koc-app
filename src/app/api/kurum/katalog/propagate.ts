import "server-only";
import type { CatalogRename } from "@/modules/catalog";
import { syncClassroomLevels } from "@/modules/enrollment/server";
import { syncCourseNames } from "@/modules/schedule/server";
import { syncHomeworkNames } from "@/modules/homework/server";
import { syncPlanNames } from "@/modules/planning/server";
import { syncCurriculumNames } from "@/modules/curriculum/server";
import { syncQuestionNames } from "@/modules/question-bank/server";

/**
 * Katalogda adı değişen ders ya da düzeyi her yere yansıtır: ad sütunu taşıyan her modül kendi tablosunu eşitler (yazma, tablonun
 * sahibi modülde kalır). Bağ kimlikle olduğu için sıra önemsiz; yarıda kalırsa tekrar çağrılabilir.
 */
export async function propagateRename(ownerId: string, r: CatalogRename) {
  await syncClassroomLevels(ownerId, r);
  await syncCourseNames(ownerId, r);
  await syncHomeworkNames(ownerId, r);
  await syncPlanNames(ownerId, r);
  await syncCurriculumNames(ownerId, r);
  await syncQuestionNames(ownerId, r);
}
