import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { parse, z } from "@/shared/validation";
import { catalogResolver } from "@/modules/catalog/server";
import { COURSE_KIND_KEYS } from "../labels";

/**
 * Kurum taşıma (transfer modülü) için sınıf dersleri: arşivlenmemiş dersler, ders, tür ve "dışarıda alınıyor" bilgisiyle.
 * Sorumlu öğretmen taşınmaz (öğretmen bir kişidir; hedefte yeniden atanır). Program satırları taşınmaz.
 */

export async function exportCoursesPackage(ownerId: string, classroomIds: string[]) {
  const courses = await prisma.course.findMany({
    where: { ownerId, classroomId: { in: classroomIds }, archivedAt: null },
    orderBy: [{ classroomId: "asc" }, { name: "asc" }],
    select: { classroomId: true, name: true, kind: true, external: true },
  });
  return { courses };
}

const CoursesPackage = z.object({
  courses: z.array(z.object({
    classroomId: z.string().min(1).max(64),
    name: z.string().trim().min(1).max(120),
    kind: z.string().refine((k) => COURSE_KIND_KEYS.includes(k)).catch("SCHOOL"),
    external: z.boolean().default(false),
  })).max(50_000),
}, "Paketteki sınıf dersleri bozuk.");

/**
 * Dersleri hedef sınıflara ekler (classroomIds: paketteki → hedefteki sınıf). Sınıfta aynı katalog dersi (arşivdeki dahil) varsa
 * atlanır: arşivdeki ders geri alınmaz, var olan değiştirilmez. Sınıfı pakette olmayan ders atlanır.
 */
export async function importCoursesPackage(ownerId: string, input: unknown, classroomIds: Map<string, string>, tx: Prisma.TransactionClient) {
  const pkg = parse(CoursesPackage, input);
  const targets = [...new Set(classroomIds.values())];
  const existing = await tx.course.findMany({ where: { ownerId, classroomId: { in: targets } }, select: { classroomId: true, subjectId: true, name: true } });
  const taken = new Set(existing.flatMap((c) => [`${c.classroomId}\u0000${c.name}`, ...(c.subjectId ? [`${c.classroomId}\u0000#${c.subjectId}`] : [])]));
  const catalog = await catalogResolver(ownerId, tx);
  const data: Prisma.CourseCreateManyInput[] = [];
  for (const c of pkg.courses) {
    const classroomId = classroomIds.get(c.classroomId);
    const subject = classroomId ? catalog.subject(c.name, c.kind) : null;
    if (!classroomId || !subject) continue;
    const byName = `${classroomId}\u0000${subject.name}`;
    const byId = `${classroomId}\u0000#${subject.id}`;
    if (taken.has(byName) || taken.has(byId)) continue;
    taken.add(byName).add(byId);
    data.push({ ownerId, classroomId, name: subject.name, subjectId: subject.id, kind: c.kind, external: c.external, teacherId: null });
  }
  await catalog.flush();
  if (data.length) await tx.course.createMany({ data });
  return { created: data.length, skipped: pkg.courses.length - data.length };
}
