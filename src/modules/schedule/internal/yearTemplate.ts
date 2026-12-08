import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { assertNoClash } from "./clashes";
import { listSlots } from "./slots";

export async function prepareClassProgramme(ownerId: string, sourceId: string, targetId: string) {
  const [source, target] = await Promise.all([listSlots(ownerId, { classroomId: sourceId }), listSlots(ownerId, { classroomId: targetId })]);
  const identity = (s: typeof source[number]) => [s.dayOfWeek, s.startTime, s.endTime, s.teacherId, s.subject].join("|");
  const exists = new Set(target.map(identity));
  const slots = source.flatMap((s) => !s.courseId || s.teacher.archivedAt || exists.has(identity(s)) ? [] : [{
    classroomId: targetId, teacherId: s.teacherId, subject: s.subject, dayOfWeek: s.dayOfWeek,
    startTime: s.startTime, endTime: s.endTime, lessonType: s.lessonType, courseId: s.courseId,
  }]);
  await assertNoClash(ownerId, slots, { confirmed: true });
  const courses = await prisma.course.findMany({
    where: { ownerId, classroomId: sourceId, archivedAt: null },
    select: { id: true, name: true, subjectId: true, kind: true, teacherId: true, external: true, teacher: { select: { archivedAt: true } } },
  });
  return { slots, courses };
}

export async function writeClassProgramme(
  db: Prisma.TransactionClient, ownerId: string, classroomId: string, template: Awaited<ReturnType<typeof prepareClassProgramme>>,
) {
  const target = await db.course.findMany({ where: { ownerId, classroomId } });
  const ids = new Map<string, string>();
  for (const { id, teacher, ...course } of template.courses) {
    const same = target.find((c) => (course.subjectId && c.subjectId === course.subjectId) || c.name === course.name);
    if (same?.archivedAt) continue;
    const match = same ?? await db.course.create({ data: { ...course, ownerId, classroomId, teacherId: teacher?.archivedAt ? null : course.teacherId } });
    ids.set(id, match.id);
  }
  const rows = template.slots.flatMap(({ courseId, ...slot }) => {
    const newId = courseId ? ids.get(courseId) : undefined;
    return newId ? [{ ...slot, ownerId, courseId: newId }] : [];
  });
  if (rows.length) {
    // Bir önizleme aynı anda açılmışsa ikinci yazımda var olan satır tekrar eklenmez.
    const existing = await db.scheduleSlot.findMany({ where: { ownerId, classroomId } });
    const missing = rows.filter((s) => !existing.some((e) => e.courseId === s.courseId && e.teacherId === s.teacherId &&
      e.dayOfWeek === s.dayOfWeek && e.startTime === s.startTime && e.endTime === s.endTime));
    if (missing.length) await db.scheduleSlot.createMany({ data: missing });
  }
}
