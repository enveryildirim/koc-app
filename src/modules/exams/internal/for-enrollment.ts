import { prisma } from "@/shared/db";

/** Kurumdaki her öğrencinin girdiği deneme sayısı (studentId → adet). Öğrenci listesi için. */
export async function resultCountsByStudent(ownerId: string) {
  const [common, personalized] = await Promise.all([
    prisma.examResult.groupBy({ by: ["studentId"], where: { student: { ownerId }, exam: { ownerId } }, _count: true }),
    prisma.examParticipant.groupBy({ by: ["studentId"], where: { answers: { not: null }, student: { ownerId }, exam: { exam: { ownerId } } }, _count: true }),
  ]);
  const counts = new Map(common.map((row) => [row.studentId, row._count]));
  for (const row of personalized) counts.set(row.studentId, (counts.get(row.studentId) ?? 0) + row._count);
  return counts;
}
