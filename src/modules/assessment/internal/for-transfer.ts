import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { parse, z } from "@/shared/validation";
import { COURSE_KIND_KEYS } from "@/modules/schedule";
import { parseCriteria } from "../index";
import { CriteriaInput } from "./rubrics";

/**
 * Kurum taşıma (transfer modülü) için puan cetvelleri. Açılmış değerlendirmeler ve notlar taşınmaz (öğrenciye bağlıdır).
 */

export async function exportRubricsPackage(ownerId: string) {
  const rows = await prisma.rubric.findMany({ where: { ownerId }, orderBy: { name: "asc" }, select: { name: true, kind: true, criteria: true } });
  return { rubrics: rows.map((r) => ({ ...r, criteria: parseCriteria(r.criteria) })) };
}

const RubricsPackage = z.object({
  rubrics: z.array(z.object({
    name: z.string().trim().min(1).max(200),
    kind: z.string().max(50).refine((k) => !k || COURSE_KIND_KEYS.includes(k)).catch(""),
    criteria: CriteriaInput,
  })).max(1_000),
}, "Paketteki puan cetvelleri bozuk.");

const nameKey = (s: string) => s.trim().replace(/\s+/g, " ").toLocaleLowerCase("tr-TR");

/** Cetvelleri ekler; hedefte aynı adlı cetvel (büyük/küçük harf önemsiz) varsa atlanır. */
export async function importRubricsPackage(ownerId: string, input: unknown, tx: Prisma.TransactionClient) {
  const pkg = parse(RubricsPackage, input);
  const taken = new Set((await tx.rubric.findMany({ where: { ownerId }, select: { name: true } })).map((r) => nameKey(r.name)));
  const data = pkg.rubrics
    .filter((r) => !taken.has(nameKey(r.name)))
    .map((r) => ({ ownerId, name: r.name, kind: r.kind, criteria: JSON.stringify(r.criteria) }));
  if (data.length) await tx.rubric.createMany({ data });
  return { created: data.length, skipped: pkg.rubrics.length - data.length };
}
