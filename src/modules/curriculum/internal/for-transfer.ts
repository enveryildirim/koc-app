import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { invalid } from "@/shared/errors";
import { parse, z } from "@/shared/validation";
import { catalogResolver } from "@/modules/catalog/server";
import { topicKey } from "../index";

/**
 * Kurum taşıma (transfer modülü) için müfredat. Konular paketteki kimlikleriyle dışa aktarılır; bu kimlikler yalnızca paket
 * içindeki bağlar içindir (soru → kazanım). İçe aktarmada her konu yeni kimlik alır.
 */

export async function exportCurriculumPackage(ownerId: string) {
  const topics = await prisma.curriculumTopic.findMany({
    where: { ownerId },
    orderBy: [{ subject: "asc" }, { grade: "asc" }, { order: "asc" }],
    select: { id: true, subject: true, grade: true, unit: true, topic: true, code: true, outcome: true, weeks: true, order: true },
  });
  return { topics };
}

const CurriculumPackage = z.object({
  topics: z.array(z.object({
    id: z.string().min(1).max(64),
    subject: z.string().trim().min(1).max(120),
    grade: z.string().trim().max(60).default(""),
    unit: z.string().max(300).default(""),
    topic: z.string().trim().min(1).max(500),
    code: z.string().max(60).default(""),
    outcome: z.string().max(5000).default(""),
    weeks: z.number().int().min(0).max(60).default(1),
    order: z.number().int().min(0).default(0),
  })).max(50_000),
}, "Paketteki müfredat bozuk.");

/** Aynı konu: aynı ders + düzey (katalog kimliği), ünite ve konu adı (yazılış farkı önemsiz), kazanım kodu. */
const sameKey = (r: { subjectId: string | null; levelId: string | null; grade: string; unit: string; topic: string; code: string }) =>
  [r.subjectId ?? "", r.levelId ?? r.grade, topicKey(r.unit), topicKey(r.topic), r.code.trim().toUpperCase()].join("\u0000");

/**
 * Paketteki konuları ekler. Hedefte önceden aynısı olan konu atlanır ve paketteki kimliği hedefteki konuya bağlanır (paketin kendi
 * içindeki tekrarlar korunur).
 * Dönen `topicIds`: paketteki konu kimliği → hedefteki konu kimliği (soruların kazanım bağı bununla kurulur).
 */
export async function importCurriculumPackage(ownerId: string, input: unknown, tx: Prisma.TransactionClient) {
  const pkg = parse(CurriculumPackage, input);
  const catalog = await catalogResolver(ownerId, tx);
  const rows = pkg.topics.map((t) => {
    const s = catalog.subject(t.subject);
    if (!s) throw invalid("Paketteki müfredatta dersi boş bir konu var.");
    const l = catalog.level(t.grade);
    return { ...t, subject: s.name, subjectId: s.id, grade: l?.name ?? t.grade, levelId: l?.id ?? null };
  });
  await catalog.flush();

  const existing = await tx.curriculumTopic.findMany({
    where: { ownerId },
    select: { id: true, subjectId: true, levelId: true, subject: true, grade: true, unit: true, topic: true, code: true, order: true },
  });
  const byKey = new Map(existing.map((r) => [sameKey(r), r.id]));
  // Yeni konular kendi setinin (ders + düzey) sonuna, paketteki sırayla eklenir
  const setOf = (r: { subject: string; grade: string }) => `${r.subject}\u0000${r.grade}`;
  const nextOrder = new Map<string, number>();
  for (const r of existing) nextOrder.set(setOf(r), Math.max(nextOrder.get(setOf(r)) ?? 0, r.order + 1));

  const topicIds = new Map<string, string>();
  const data: Prisma.CurriculumTopicCreateManyInput[] = [];
  for (const t of [...rows].sort((a, b) => a.order - b.order)) {
    const { id: packageId, ...r } = t;
    const key = sameKey(r);
    const hit = byKey.get(key);
    if (hit) {
      topicIds.set(packageId, hit);
      continue;
    }
    const id = randomUUID();
    const order = nextOrder.get(setOf(r)) ?? 0;
    nextOrder.set(setOf(r), order + 1);
    data.push({ ...r, id, ownerId, order }); // paketteki sıra yerine setin sonundan devam eder
    topicIds.set(packageId, id);
  }
  if (data.length) await tx.curriculumTopic.createMany({ data });
  return { created: data.length, skipped: rows.length - data.length, topicIds };
}
