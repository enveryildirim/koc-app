import { activeAcademicYear, listStudents, studentSchoolRecords } from "@/modules/enrollment/server";
import {
  SCHOOL_PASS_SCORE, absenceStatus, normalizeAbsenceLimits, schoolRisk, termScore, yearScore,
  type AbsenceLimits, type AbsenceStatus, type SchoolRisk,
} from "@/modules/enrollment";
import { prisma } from "@/shared/db";
import { field, parse, z } from "@/shared/validation";

const LIMITS_KEY = "schoolAbsenceLimits";

/** Birimin okul devamsızlık sınırı (yıllık gün); ayar yoksa özürsüz 10, toplam 30, uyarı 2 gün kala. */
export async function absenceLimits(ownerId: string): Promise<AbsenceLimits> {
  const row = await prisma.setting.findUnique({ where: { ownerId_key: { ownerId, key: LIMITS_KEY } } });
  try {
    return normalizeAbsenceLimits(row ? JSON.parse(row.value) : null);
  } catch {
    return normalizeAbsenceLimits(null);
  }
}

const LimitsInput = z
  .object({
    unexcused: field.int(1, 365, "Özürsüz sınır 1–365 gün olmalı."),
    total: field.int(1, 365, "Toplam sınır 1–365 gün olmalı."),
    warnWithin: field.int(0, 30, "Uyarı 0–30 gün kala olmalı."),
  })
  .refine((v) => v.unexcused <= v.total, "Özürsüz sınır toplam sınırdan büyük olamaz.");

/** Gövde: { unexcused, total, warnWithin }. */
export async function saveAbsenceLimits(ownerId: string, input: unknown): Promise<AbsenceLimits> {
  const value = parse(LimitsInput, input);
  await prisma.setting.upsert({
    where: { ownerId_key: { ownerId, key: LIMITS_KEY } },
    create: { ownerId, key: LIMITS_KEY, value: JSON.stringify(value) },
    update: { value: JSON.stringify(value) },
  });
  return value;
}

export type SchoolStanding = {
  studentId: string;
  absence: { excused: number; unexcused: number; status: AbsenceStatus };
  /** Ders başına dönem puanları (yılın dönem sırasıyla) ve yıl sonu ortalaması; notu olmayan ders yok. */
  subjects: { subjectId: string; name: string; terms: (number | null)[]; year: number | null }[];
  weak: string[];
  risk: SchoolRisk;
};

/**
 * Öğrencilerin aktif eğitim yılındaki okul durumu: yıllık devamsızlık ve sınıra göre durumu, ders ders yıl sonu
 * ortalaması (girilmiş dönemlerden), zayıf dersler ve kalma/sorumluluk riski. Yıl içinde ortalama girilen dönemlerden
 * hesaplanır, yani risk "şu ana kadarki" durumdur. Aktif yıl yoksa null.
 */
export async function schoolStandings(ownerId: string, studentIds: string[]) {
  const year = await activeAcademicYear(ownerId);
  if (!year) return null;
  const [records, limits] = await Promise.all([studentSchoolRecords(ownerId, studentIds, year.id), absenceLimits(ownerId)]);
  const termIndex = new Map(records.terms.map((t, i) => [t.id, i]));
  const standings = new Map<string, SchoolStanding>();
  for (const id of studentIds) {
    const absences = records.absences.filter((a) => a.studentId === id);
    const absence = { excused: absences.reduce((n, a) => n + a.excused, 0), unexcused: absences.reduce((n, a) => n + a.unexcused, 0) };
    const bySubject = new Map<string, { subjectId: string; name: string; terms: (number | null)[] }>();
    for (const g of records.grades) {
      if (g.studentId !== id) continue;
      const entry = bySubject.get(g.subjectId) ?? { subjectId: g.subjectId, name: g.subject, terms: records.terms.map(() => null) };
      const i = termIndex.get(g.termId);
      if (i !== undefined) entry.terms[i] = termScore(g.grades);
      bySubject.set(g.subjectId, entry);
    }
    const subjects = [...bySubject.values()]
      .map((s) => ({ ...s, year: yearScore(s.terms) }))
      .sort((a, b) => a.name.localeCompare(b.name, "tr"));
    const weak = subjects.filter((s) => s.year !== null && s.year < SCHOOL_PASS_SCORE).map((s) => s.name);
    standings.set(id, { studentId: id, absence: { ...absence, status: absenceStatus(absence, limits) }, subjects, weak, risk: schoolRisk(weak.length) });
  }
  return { year: { id: year.id, year: year.year }, terms: records.terms, limits, standings };
}

/**
 * Özet için dikkat isteyenler: devamsızlık sınırını aşan ya da yaklaşan, zayıf dersi olan öğrenciler (en ağır durum
 * önce). `includeRisk` kapalıysa (ör. ortaokul) zayıf ders ve risk listelenmez.
 */
export async function schoolWatchList(ownerId: string, { includeRisk }: { includeRisk: boolean }) {
  const students = await listStudents(ownerId, {}, "name");
  if (!students.length) return null;
  const data = await schoolStandings(ownerId, students.map((s) => s.id));
  if (!data) return null;
  const nameOf = new Map(students.map((s) => [s.id, `${s.firstName} ${s.lastName}`]));
  const weight = (s: SchoolStanding) =>
    (s.absence.status === "over" ? 4 : 0) + (includeRisk && s.risk === "repeat" ? 3 : 0) + (s.absence.status === "near" ? 2 : 0) + (includeRisk && s.risk === "responsible" ? 1 : 0);
  const rows = [...data.standings.values()]
    .filter((s) => weight(s) > 0)
    .map((s) => ({ ...s, name: nameOf.get(s.studentId) ?? "", weight: weight(s) }))
    .sort((a, b) => b.weight - a.weight || a.name.localeCompare(b.name, "tr"));
  return { limits: data.limits, rows };
}
