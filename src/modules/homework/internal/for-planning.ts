import { endOfDay, startOfDay } from "@/shared/date";
import { prisma } from "@/shared/db";
import { assigneeLabel } from "../labels";

/**
 * Takvim için: teslim tarihi aralıkta olan ödevler. Sınıf(lar) verilirse yalnızca onlarınkiler.
 * `studentIds`: öğrenciye özel ödevde verildiği öğrenciler, bütün sınıfa verildiyse null.
 */
export async function homeworkDueBetween(ownerId: string, from: string, to: string, classroomId?: string | string[]) {
  const rows = await prisma.homework.findMany({
    where: {
      ownerId,
      dueDate: { gte: startOfDay(from), lte: endOfDay(to) },
      ...(classroomId !== undefined ? { classroomId: { in: ([] as string[]).concat(classroomId) } } : {}),
    },
    select: { id: true, kind: true, title: true, subject: true, dueDate: true, classroomId: true, individual: true, classroom: { select: { name: true } },
      statuses: { where: { homework: { individual: true } }, select: { studentId: true, student: { select: { firstName: true, lastName: true } } } } },
    orderBy: { dueDate: "asc" },
  });
  return rows.map(({ statuses, individual, classroom, ...h }) => ({
    ...h,
    assignee: assigneeLabel(classroom.name, individual, statuses.map((s) => s.student)),
    studentIds: individual ? statuses.map((s) => s.studentId) : null,
  }));
}
