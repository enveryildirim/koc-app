import { prisma } from "@/shared/db";
import { invalid, notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tarih YYYY-AA-GG biçiminde olmalı.");
const TermsInput = z.object({
  terms: z.array(z.object({
    id: z.string().optional(),
    name: field.text(60, "Dönem adı gerekli (en çok 60 karakter)."),
    startsOn: day,
    endsOn: day,
  })).max(6, "Bir yılda en çok 6 dönem olabilir."),
});

export function listAcademicTerms(ownerId: string, academicYearId: string) {
  return prisma.academicTerm.findMany({ where: { academicYearId, academicYear: { ownerId } }, orderBy: { startsOn: "asc" } });
}

/**
 * Yılın dönemlerini verilen listeyle eşitler: `id`si olan güncellenir, olmayan eklenir, listede olmayan silinir.
 * Dönemler yılın içinde kalmalı ve çakışmamalı. Gövde: { terms: [{ id?, name, startsOn, endsOn }] }.
 */
export async function saveAcademicTerms(ownerId: string, academicYearId: string, input: unknown) {
  const { terms } = parse(TermsInput, input);
  const year = await prisma.academicYear.findFirst({ where: { id: academicYearId, ownerId } });
  if (!year) throw notFound("Eğitim yılı bulunamadı.");
  const sorted = [...terms].sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  sorted.forEach((t, i) => {
    if (t.startsOn > t.endsOn) throw invalid(`“${t.name}”: bitiş başlangıçtan önce olamaz.`);
    if (t.startsOn < year.startsOn || t.endsOn > year.endsOn) throw invalid(`“${t.name}” eğitim yılının içinde olmalı.`);
    if (i > 0 && t.startsOn <= sorted[i - 1].endsOn) throw invalid(`“${sorted[i - 1].name}” ile “${t.name}” çakışıyor.`);
  });
  return prisma.$transaction(async (tx) => {
    const existing = await tx.academicTerm.findMany({ where: { academicYearId }, select: { id: true } });
    const keep = new Set(sorted.flatMap((t) => (t.id ? [t.id] : [])));
    if ([...keep].some((id) => !existing.some((e) => e.id === id))) throw notFound("Dönem bulunamadı.");
    await tx.academicTerm.deleteMany({ where: { academicYearId, id: { notIn: [...keep] } } });
    for (const { id, ...data } of sorted) {
      if (id) await tx.academicTerm.update({ where: { id }, data });
      else await tx.academicTerm.create({ data: { academicYearId, ...data } });
    }
    return tx.academicTerm.findMany({ where: { academicYearId }, orderBy: { startsOn: "asc" } });
  });
}

/** Verilen günü kapsayan dönem (yılıyla); yoksa null. */
export function academicTermOn(ownerId: string, date: string) {
  return prisma.academicTerm.findFirst({
    where: { academicYear: { ownerId }, startsOn: { lte: date }, endsOn: { gte: date } },
    include: { academicYear: { select: { id: true, year: true } } },
  });
}

/** Birimin bütün dönemleri, yeniden eskiye (raporlarda dönem seçimi için). */
export function allAcademicTerms(ownerId: string) {
  return prisma.academicTerm.findMany({
    where: { academicYear: { ownerId } },
    include: { academicYear: { select: { id: true, year: true } } },
    orderBy: { startsOn: "desc" },
  });
}

/** Kurumun dönemi (yılıyla); yoksa / başka kurumunsa null. */
export function findAcademicTerm(ownerId: string, id: string) {
  return prisma.academicTerm.findFirst({ where: { id, academicYear: { ownerId } }, include: { academicYear: { select: { id: true, year: true } } } });
}
