import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { parse, z } from "@/shared/validation";
import { parseContent, plainText, searchKey } from "../index";
import { canonizer } from "./canonizer";
import { hashDistance, IMAGE_SAME } from "./image-hash";
import { searchOf } from "./item-fields";

/**
 * Kurum taşıma (transfer modülü) için soru havuzu. Sorular ve (isteğe bağlı) kaynakları dışa aktarılır; dosyalar (soru görseli,
 * kaynak PDF / resimleri) anahtarlarıyla listelenir, paketi transfer modülü kurar. Genel havuz yayını, öğretmenin kişisel sorusuyla
 * bağ ve arama anahtarı taşınmaz (anahtar hedefte yeniden hesaplanır).
 */

const ITEM_FIELDS = {
  sourceId: true, page: true, crop: true, curriculumTopicId: true, archivedAt: true, imageKey: true, type: true, content: true,
  subject: true, topic: true, grade: true, difficulty: true, level: true, answer: true, text: true, explanation: true, sourceNote: true,
  origin: true, needsReview: true, agentNote: true, basis: true, answerBy: true, agentFilled: true, transcript: true, transcriptBy: true, imageHash: true,
  createdAt: true,
} as const;

/**
 * archived: arşivdeki sorular da; sources: kaynak dosyaları (PDF / resimler) ve sorunun kaynaktaki yeri de. Kaynaklar seçildiyse
 * hepsi pakete girer (henüz kesilmemiş kaynak da).
 */
export async function exportQuestionPackage(ownerId: string, opts: { archived: boolean; sources: boolean }) {
  const rows = await prisma.questionItem.findMany({
    where: { ownerId, ...(opts.archived ? {} : { archivedAt: null }) },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: ITEM_FIELDS,
  });
  const items = rows.map((r) => (opts.sources ? r : { ...r, sourceId: null, page: null, crop: "" }));
  const sources = opts.sources
    ? (await prisma.questionSource.findMany({ where: { ownerId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, name: true, kind: true, files: true } }))
      .map((s) => ({ ...s, files: keysOf(s.files) }))
    : [];
  const files = [...new Set([...items.map((r) => r.imageKey), ...sources.flatMap((s) => s.files)].filter(Boolean))];
  return { data: { sources, items }, files };
}

const keysOf = (files: string): string[] => {
  try {
    const v = JSON.parse(files);
    return Array.isArray(v) ? v.filter((k): k is string => typeof k === "string") : [];
  } catch {
    return [];
  }
};

const text = (max: number) => z.string().max(max).default("");
const QuestionPackage = z.object({
  sources: z.array(z.object({
    id: z.string().min(1).max(64),
    name: z.string().trim().min(1).max(120),
    kind: z.enum(["PDF", "IMAGE"]),
    files: z.array(z.string().max(80)).max(500),
  })).max(10_000),
  items: z.array(z.object({
    sourceId: z.string().max(64).nullable().default(null),
    page: z.number().int().min(1).max(100_000).nullable().default(null),
    crop: text(200),
    curriculumTopicId: z.string().max(64).nullable().default(null),
    archivedAt: z.coerce.date().nullable().default(null),
    imageKey: text(80),
    type: z.enum(["MC", "TF", "OPEN", "FILL"]),
    content: text(100_000),
    subject: z.string().trim().min(1).max(120),
    topic: text(500),
    grade: text(60),
    difficulty: z.number().int().min(1).max(3).default(2),
    level: text(40),
    answer: text(5_000),
    text: text(100_000),
    explanation: text(20_000),
    sourceNote: text(1_000),
    origin: z.enum(["MANUAL", "AUTO", "AI"]).default("MANUAL"),
    needsReview: z.boolean().default(false),
    agentNote: text(5_000),
    basis: text(20),
    answerBy: text(20),
    agentFilled: text(40),
    transcript: text(100_000),
    transcriptBy: text(20),
    imageHash: text(64),
    createdAt: z.coerce.date().optional(),
  })).max(200_000),
}, "Paketteki soru havuzu bozuk.");

/** Yazılı sorunun karşılaştırma anahtarı: tür + kök ve şıkların arama biçimi (büyük/küçük harf, şapka, noktalama önemsiz). */
const writtenKey = (type: string, content: string) => {
  const c = parseContent(content);
  const k = c ? searchKey(plainText(c)) : "";
  return k ? `${type}\u0000${k}` : "";
};

const CHUNK = 200;

/**
 * Paketteki soruları ekler. Hedef havuzda önceden aynısı olan soru atlanır: görselli soruda görsel parmak izi (havuzdaki "aynı görsel"
 * eşiği), yazılı soruda tür + metin. Paketin kendi içindeki tekrarlar korunur (kaynak kurumda da öyleydi; taşıma birebir kopyadır).
 * Kaynak: sorusu olan kaynak en az bir sorusu eklenirse açılır; pakette sorusu olmayan (henüz kesilmemiş) kaynak, hedefte aynı
 * ad ve türde kaynak yoksa açılır.
 * - topicIds: paketteki müfredat konusu → hedefteki konu (müfredat aynı pakette geldiyse); yoksa kazanım adla eşleştirilir.
 * - fileKeys: paketteki dosya anahtarı → hedefte yazılmış dosyanın anahtarı. Görseli pakette olmayan görselli soru atlanır.
 * Dönen `usedKeys`: eklenen kayıtların kullandığı hedef anahtarları (kullanılmayan dosyalar transfer modülünce silinir).
 */
export async function importQuestionPackage(
  ownerId: string,
  input: unknown,
  ctx: { topicIds: Map<string, string>; fileKeys: Map<string, string> },
  tx: Prisma.TransactionClient,
) {
  const pkg = parse(QuestionPackage, input);
  const canon = await canonizer(ownerId, tx);
  const existing = await tx.questionItem.findMany({ where: { ownerId }, select: { type: true, content: true, imageHash: true } });
  const hashes = existing.flatMap((r) => (!r.content && r.imageHash ? [r.imageHash] : []));
  const knownHash = (h: string) => !!h && hashes.some((x) => hashDistance(x, h) <= IMAGE_SAME);
  const written = new Set(existing.flatMap((r) => (r.content ? [writtenKey(r.type, r.content)] : [])).filter(Boolean));
  const sourcesById = new Map(pkg.sources.map((s) => [s.id, s]));
  const newSources = new Map<string, Prisma.QuestionSourceCreateManyInput>();
  const usedKeys = new Set<string>();
  const fileOf = (key: string) => (key ? ctx.fileKeys.get(key) : undefined);
  /** Kaynağın hedefteki kaydı (ilk çağrıda hazırlanır); dosyalarından biri pakette yoksa kaynak açılmaz. */
  const sourceRow = (src: (typeof pkg.sources)[number]) => {
    let row = newSources.get(src.id);
    if (!row) {
      const keys = src.files.map(fileOf).filter((k): k is string => !!k);
      if (keys.length !== src.files.length || !keys.length) return null;
      row = { id: randomUUID(), ownerId, name: src.name, kind: src.kind, files: JSON.stringify(keys) };
      newSources.set(src.id, row);
    }
    return row;
  };

  const rows: Prisma.QuestionItemCreateManyInput[] = [];
  let skipped = 0;
  let missing = 0;
  for (const it of pkg.items) {
    const imageKey = fileOf(it.imageKey) ?? "";
    if (!it.content && !imageKey) {
      // Görselli soru, görseli pakette yok
      missing++;
      continue;
    }
    if (it.content ? written.has(writtenKey(it.type, it.content)) : knownHash(it.imageHash)) {
      skipped++;
      continue;
    }
    const src = it.sourceId ? sourcesById.get(it.sourceId) : undefined;
    const sourceId = src ? (sourceRow(src)?.id ?? null) : null;

    const c = canon({ subject: it.subject, grade: it.grade, topic: it.topic, curriculumTopicId: it.curriculumTopicId ? (ctx.topicIds.get(it.curriculumTopicId) ?? null) : null });
    if (imageKey) usedKeys.add(imageKey);
    rows.push({
      ...c, ownerId, sourceId, page: sourceId ? it.page : null, crop: sourceId ? it.crop : "", archivedAt: it.archivedAt, imageKey,
      type: it.type, content: it.content, difficulty: it.difficulty, level: it.level, answer: it.answer, text: it.text,
      explanation: it.explanation, sourceNote: it.sourceNote, searchText: searchOf(c, it.text, it.sourceNote), origin: it.origin,
      needsReview: it.needsReview, agentNote: it.agentNote, basis: it.basis, answerBy: it.answerBy, agentFilled: it.agentFilled, transcript: it.transcript,
      transcriptBy: it.transcriptBy, imageHash: it.imageHash, ...(it.createdAt ? { createdAt: it.createdAt } : {}),
    });
  }

  // Pakette sorusu olmayan kaynaklar (henüz kesilmemiş PDF): hedefte aynı ad ve türde kaynak yoksa
  const withItems = new Set(pkg.items.flatMap((it) => (it.sourceId ? [it.sourceId] : [])));
  const lonely = pkg.sources.filter((s) => !withItems.has(s.id));
  let sourcesSkipped = 0;
  if (lonely.length) {
    const names = new Set((await tx.questionSource.findMany({ where: { ownerId }, select: { name: true, kind: true } })).map((s) => `${s.kind}\u0000${s.name}`));
    for (const s of lonely) {
      if (names.has(`${s.kind}\u0000${s.name}`) || !sourceRow(s)) sourcesSkipped++;
    }
  }
  // Sorusu olup hiçbir sorusu eklenmeyen kaynak (hepsi hedefte vardı) da atlanmış sayılır
  sourcesSkipped += pkg.sources.filter((s) => withItems.has(s.id) && !newSources.has(s.id)).length;

  await canon.flush();
  const sources = [...newSources.values()];
  for (const s of sources) for (const k of JSON.parse(s.files) as string[]) usedKeys.add(k);
  if (sources.length) await tx.questionSource.createMany({ data: sources });
  for (let i = 0; i < rows.length; i += CHUNK) await tx.questionItem.createMany({ data: rows.slice(i, i + CHUNK) });
  return { created: rows.length, skipped, missing, sources: { created: sources.length, skipped: sourcesSkipped }, usedKeys };
}
