import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { invalid } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { catalogResolver } from "@/modules/catalog/server";
import { academicYearLabel } from "../academicYear";
import { activeAcademicYear } from "./academicYears";
import { normClassName } from "./classrooms";

/**
 * Kurum taşıma (transfer modülü) için sınıf iskeleti: etkin eğitim yılının arşivlenmemiş sınıfları, adı ve düzeyiyle.
 * Öğrenci, ek üye, yerleşim ve etüt mesulü taşınmaz. Sınıfın dersleri schedule modülünündür (for-transfer orada).
 */

/** Etkin yılın sınıfları; kurumda etkin yıl yoksa eski düzendeki yılsız sınıflar (year: null). */
export async function exportClassesPackage(ownerId: string) {
  const active = await activeAcademicYear(ownerId);
  const classrooms = await prisma.classroom.findMany({
    where: { ownerId, academicYearId: active?.id ?? null, archivedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true, level: true },
  });
  return { year: active ? { year: active.year, startsOn: active.startsOn, endsOn: active.endsOn } : null, classrooms };
}

const ClassesPackage = z.object({
  year: z.object({ year: z.number().int().min(2000).max(2099), startsOn: field.ymd(), endsOn: field.ymd() }).nullable(),
  classrooms: z.array(z.object({
    id: z.string().min(1).max(64),
    name: z.string().transform(normClassName).pipe(z.string().min(1).max(60)),
    level: z.string().max(60).default(""),
  })).max(5_000),
}, "Paketteki sınıflar bozuk.");

/** Hedef yıl seçeneği: kurumun bir yılı ya da paketteki yılın yeni açılması ("new"). */
export type YearChoice = { id: string; label: string };

/**
 * Sınıfların ekleneceği eğitim yılı seçenekleri ve varsayılan seçim. Varsayılan: hedefte paketteki yılla aynı numaralı yıl, yoksa
 * etkin yıl, o da yoksa paketteki yılın yeni açılması. Paketteki yıl, hedefteki bir yılla aynı numarada ya da tarihleri çakışıyorsa
 * yeni açılamaz. Seçenek yoksa (hedefte yıl yok, pakette de yok) sınıflar yılsız açılır (selected: null).
 */
export async function classYearChoices(ownerId: string, input: unknown, tx: Prisma.TransactionClient) {
  const { year } = parse(ClassesPackage, input);
  const years = await tx.academicYear.findMany({ where: { ownerId }, orderBy: { year: "desc" } });
  const options: YearChoice[] = years.map((y) => ({ id: y.id, label: `${academicYearLabel(y.year)}${y.active ? " (etkin)" : ""}` }));
  const canCreate = !!year && !years.some((y) => y.year === year.year || (y.startsOn <= year.endsOn && y.endsOn >= year.startsOn));
  if (year && canCreate) options.push({ id: "new", label: `${academicYearLabel(year.year)} (paketteki yıl, yeni açılır)` });
  const preferred = (year && years.find((y) => y.year === year.year)) ?? years.find((y) => y.active);
  return { options, selected: preferred?.id ?? (canCreate ? "new" : (options[0]?.id ?? null)) };
}

/**
 * Sınıfları seçilen yıla ekler. yearId: kurumun yılı ya da "new" (paketteki yıl açılır; kurumda hiç yıl ve sınıf yoksa etkin olur).
 * Yılda aynı adlı sınıf varsa atlanır, paketteki kimliği o sınıfa bağlanır. Dönen `classroomIds`: paketteki → hedefteki sınıf.
 */
export async function importClassesPackage(ownerId: string, input: unknown, yearId: string | null, tx: Prisma.TransactionClient) {
  const pkg = parse(ClassesPackage, input);
  const { options } = await classYearChoices(ownerId, pkg, tx);
  if (yearId ? !options.some((o) => o.id === yearId) : options.length) throw invalid("Sınıfların ekleneceği eğitim yılını seçin.");
  let targetYear: string | null = yearId;
  let yearCreated = false;
  if (yearId === "new" && pkg.year) {
    const empty = !(await tx.academicYear.count({ where: { ownerId } })) && !(await tx.classroom.count({ where: { ownerId } }));
    targetYear = (await tx.academicYear.create({ data: { ownerId, ...pkg.year, active: empty } })).id;
    yearCreated = true;
  }

  const existing = await tx.classroom.findMany({ where: { ownerId, academicYearId: targetYear }, select: { id: true, name: true } });
  const byName = new Map(existing.map((c) => [c.name, c.id]));
  const catalog = await catalogResolver(ownerId, tx);
  const classroomIds = new Map<string, string>();
  const data: Prisma.ClassroomCreateManyInput[] = [];
  for (const c of pkg.classrooms) {
    const hit = byName.get(c.name);
    if (hit) {
      classroomIds.set(c.id, hit);
      continue;
    }
    const l = catalog.level(c.level);
    const id = randomUUID();
    data.push({ id, ownerId, academicYearId: targetYear, name: c.name, level: l?.name ?? "", levelId: l?.id ?? null });
    byName.set(c.name, id);
    classroomIds.set(c.id, id);
  }
  await catalog.flush();
  if (data.length) await tx.classroom.createMany({ data });
  const label = pkg.year && yearCreated ? academicYearLabel(pkg.year.year) : undefined;
  return { created: data.length, skipped: pkg.classrooms.length - data.length, classroomIds, yearCreated: label };
}
