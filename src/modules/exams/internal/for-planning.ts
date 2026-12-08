import { endOfDay, startOfDay } from "@/shared/date";
import { prisma } from "@/shared/db";

/** Takvim için: tarihi aralıkta olan denemeler (YYYY-MM-DD, iki uç dahil). */
export async function examsBetween(ownerId: string, from: string, to: string) {
  return prisma.exam.findMany({
    where: { ownerId, date: { gte: startOfDay(from), lte: endOfDay(to) } },
    select: { id: true, name: true, type: true, date: true, targetStudentId: true },
    orderBy: { date: "asc" },
  });
}
