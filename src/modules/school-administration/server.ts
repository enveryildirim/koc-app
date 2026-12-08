import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import type { CatalogRename } from "@/modules/catalog";
import { updateLevel, updateSubject } from "@/modules/catalog/server";
import { deleteClassroom, syncClassroomLevels } from "@/modules/enrollment/server";
import { deleteCourse, updateCourse, syncCourseNames, sessionCountForClassroom, removeClassroomSlots } from "@/modules/schedule/server";
import { homeworkCountForClassroom, moveClassHomework, syncHomeworkNames } from "@/modules/homework/server";
import { planCountForClassroom, calendarCountForClassroom, moveClassPlans, relinkPlans, syncPlanNames } from "@/modules/planning/server";
import { assessmentCount, relinkPlanItems } from "@/modules/assessment/server";
import { deleteCurriculumSet, importCurriculum, loadSampleCurriculum, saveCurriculumSet, syncCurriculumNames } from "@/modules/curriculum/server";
import { syncQuestionNames, tidyBank } from "@/modules/question-bank/server";

async function syncCatalogLabels(ownerId: string, rename: CatalogRename, tx: Prisma.TransactionClient) {
  await syncClassroomLevels(ownerId, rename, tx);
  await syncCourseNames(ownerId, rename, tx);
  await syncHomeworkNames(ownerId, rename, tx);
  await relinkPlanItems(ownerId, await syncPlanNames(ownerId, rename, tx), tx);
  await syncCurriculumNames(ownerId, rename, tx);
  await syncQuestionNames(ownerId, rename, tx);
}

export function changeCatalogSubject(ownerId: string, id: string, input: unknown) {
  return prisma.$transaction(async (tx) => {
    const subject = await updateSubject(ownerId, id, input, tx);
    if (subject.renamed) await syncCatalogLabels(ownerId, { subject: subject.renamed }, tx);
    return { name: subject.name, code: subject.code };
  }, { timeout: 30_000 });
}

export function changeCatalogLevel(ownerId: string, id: string, input: unknown) {
  return prisma.$transaction(async (tx) => {
    const level = await updateLevel(ownerId, id, input, tx);
    if (level.renamed) await syncCatalogLabels(ownerId, { level: level.renamed }, tx);
    return { name: level.name, code: level.code };
  }, { timeout: 30_000 });
}

export function changeClassCourse(ownerId: string, id: string, input: unknown) {
  return prisma.$transaction(async (tx) => {
    const { switched } = await updateCourse(ownerId, id, input, tx);
    if (!switched) return {};
    const { classroomId, from, to } = switched;
    const homework = await moveClassHomework(ownerId, classroomId, from, to, tx);
    const plans = await moveClassPlans(ownerId, classroomId, from, to, tx);
    if (plans.moved || plans.merged) await relinkPlans(ownerId, to.name, tx, classroomId);
    await relinkPlanItems(ownerId, plans.remap, tx);
    return { homework, plans: { moved: plans.moved, merged: plans.merged } };
  }, { timeout: 30_000 });
}

export function removeClassCourse(ownerId: string, id: string) {
  return prisma.$transaction(async (tx) => {
    const keepHistory = (await assessmentCount(ownerId, { courseId: id }, tx)) > 0;
    return deleteCourse(ownerId, id, { keepHistory }, tx);
  });
}

export function removeClassroom(ownerId: string, id: string) {
  return prisma.$transaction(async (tx) => {
    const history = await Promise.all([
      sessionCountForClassroom(ownerId, id, tx),
      homeworkCountForClassroom(ownerId, id, tx),
      planCountForClassroom(ownerId, id, tx),
      assessmentCount(ownerId, { classroomId: id }, tx),
      calendarCountForClassroom(ownerId, id, tx),
    ]);
    const result = await deleteClassroom(ownerId, id, { keepHistory: history.some((count) => count > 0) }, tx);
    if (result.archived) await removeClassroomSlots(ownerId, id, tx);
    return result;
  });
}

function withCurriculumUpdate<T extends { subjects: string[] }>(ownerId: string, write: (tx: Prisma.TransactionClient) => Promise<T>) {
  return prisma.$transaction(async (tx) => {
    const result = await write(tx);
    for (const subject of result.subjects) await relinkPlans(ownerId, subject, tx);
    if (result.subjects.length) await tidyBank(ownerId, tx);
    return result;
  }, { timeout: 30_000 });
}

export function storeCurriculumSet(ownerId: string, input: unknown) {
  return withCurriculumUpdate(ownerId, (tx) => saveCurriculumSet(ownerId, input, tx));
}

export function uploadCurriculum(ownerId: string, input: unknown) {
  return withCurriculumUpdate(ownerId, (tx) => importCurriculum(ownerId, input, tx));
}

export function addSampleCurriculum(ownerId: string) {
  return withCurriculumUpdate(ownerId, (tx) => loadSampleCurriculum(ownerId, tx));
}

export async function removeCurriculumSet(ownerId: string, input: unknown) {
  const { deleted } = await withCurriculumUpdate(ownerId, (tx) => deleteCurriculumSet(ownerId, input, tx));
  return { deleted };
}
