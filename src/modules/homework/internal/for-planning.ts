import { endOfDay, startOfDay } from "@/shared/date";
import { prisma } from "@/shared/db";

/** Takvim için: teslim tarihi aralıkta olan ödevler. Sınıf(lar) verilirse yalnızca onlarınkiler. */
export async function homeworkDueBetween(ownerId: string, from: string, to: string, classroomId?: string | string[]) {
  return prisma.homework.findMany({
    where: {
      ownerId,
      dueDate: { gte: startOfDay(from), lte: endOfDay(to) },
      ...(classroomId !== undefined ? { classroomId: { in: ([] as string[]).concat(classroomId) } } : {}),
    },
    select: { id: true, kind: true, title: true, subject: true, dueDate: true, classroomId: true, classroom: { select: { name: true } } },
    orderBy: { dueDate: "asc" },
  });
}
