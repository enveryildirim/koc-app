import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { parse, z } from "@/shared/validation";
import { cleanCode, levelKey, normGrade, SUBJECT_KINDS, subjectKey, suggestLevelCode, suggestSubjectCode } from "../index";

/**
 * Kurum taşıma (transfer modülü) için katalog: dışa aktarma ve pakette gelen ders / düzeylerin hedef kurumun kataloğuna eklenmesi.
 * Eşleşme `key` iledir (yazılış farkı önemsiz): hedefte varsa dokunulmaz, yoksa paketteki ad, kod, tür ve sırayla açılır.
 */

export async function exportCatalogPackage(ownerId: string) {
  const [subjects, levels] = await Promise.all([
    prisma.subject.findMany({ where: { ownerId }, orderBy: { name: "asc" }, select: { name: true, code: true, kind: true } }),
    prisma.level.findMany({ where: { ownerId }, orderBy: [{ order: "asc" }, { name: "asc" }], select: { name: true, code: true, order: true } }),
  ]);
  return { subjects, levels };
}

const name = z.string().trim().min(1).max(120);
const CatalogPackage = z.object({
  subjects: z.array(z.object({ name, code: z.string().max(40).default(""), kind: z.string().default("SCHOOL") })).max(2000),
  levels: z.array(z.object({ name, code: z.string().max(40).default(""), order: z.number().int().min(0).max(10_000).default(200) })).max(2000),
}, "Paketteki katalog bozuk.");

const squash = (s: string) => s.trim().replace(/\s+/g, " ");
const capFirst = (s: string) => s.charAt(0).toLocaleUpperCase("tr-TR") + s.slice(1);

export async function importCatalogPackage(ownerId: string, input: unknown, tx: Prisma.TransactionClient) {
  const pkg = parse(CatalogPackage, input);
  const [subjects, levels] = await Promise.all([
    tx.subject.findMany({ where: { ownerId }, select: { key: true, code: true } }),
    tx.level.findMany({ where: { ownerId }, select: { key: true, code: true } }),
  ]);
  const sKeys = new Set(subjects.map((s) => s.key));
  const lKeys = new Set(levels.map((l) => l.key));
  const sCodes = new Set(subjects.map((s) => s.code));
  const lCodes = new Set(levels.map((l) => l.code));
  // Paketteki kod hedefte boştaysa korunur (eşleştirme ve içe aktarma dosyaları kodla çalışabilir); doluysa addan önerilir
  const code = (given: string, taken: Set<string>, suggest: () => string) => {
    const c = cleanCode(given);
    const out = c && !taken.has(c) ? c : suggest();
    taken.add(out);
    return out;
  };

  const newSubjects: Prisma.SubjectCreateManyInput[] = [];
  for (const s of pkg.subjects) {
    const clean = capFirst(squash(s.name));
    const key = subjectKey(clean);
    if (!key || sKeys.has(key)) continue;
    sKeys.add(key);
    const kind = SUBJECT_KINDS.includes(s.kind) ? s.kind : "SCHOOL";
    newSubjects.push({ id: randomUUID(), ownerId, name: clean, key, kind, code: code(s.code, sCodes, () => suggestSubjectCode(clean, sCodes)) });
  }
  const newLevels: Prisma.LevelCreateManyInput[] = [];
  for (const l of pkg.levels) {
    const clean = capFirst(normGrade(squash(l.name)));
    const key = levelKey(clean);
    if (!key || lKeys.has(key)) continue;
    lKeys.add(key);
    newLevels.push({ id: randomUUID(), ownerId, name: clean, key, order: l.order, code: code(l.code, lCodes, () => suggestLevelCode(clean, lCodes)) });
  }
  if (newSubjects.length) await tx.subject.createMany({ data: newSubjects });
  if (newLevels.length) await tx.level.createMany({ data: newLevels });
  return {
    subjects: { created: newSubjects.length, skipped: pkg.subjects.length - newSubjects.length },
    levels: { created: newLevels.length, skipped: pkg.levels.length - newLevels.length },
  };
}
