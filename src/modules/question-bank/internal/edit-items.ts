import { prisma } from "@/shared/db";
import { invalid, notFound } from "@/shared/errors";
import { removeFiles } from "@/shared/storage";
import { normalizeLevel } from "@/shared/cognitive";
import { field, parse, z } from "@/shared/validation";
import { isQuestionType, normalizeAnswer, parseContent, QUESTION_TYPES, type QuestionPatch } from "../index";
import { canonizer } from "./canonizer";
import { checkImages, storeImages } from "./item-images";
import { cleanExplanation, cleanSourceNote, cleanWritten, DIFFICULTY_MSG, searchOf, str, WrittenExtraInput } from "./item-fields";

type Patch = Omit<QuestionPatch, "answer" | "archived" | "approved"> & { archivedAt?: Date | null; needsReview?: false; agentFilled?: "" };

/** Toplu düzenleme: { ids, set }. set'te yalnızca gönderilen alanlar değişir; null alanı boşaltır. */
const optString = z.string().nullish();
const PatchInput = z.object({
  archived: z.boolean().optional(),
  approved: z.boolean().optional(),
  subject: optString,
  topic: optString,
  grade: optString,
  difficulty: field.int(1, 3, DIFFICULTY_MSG).optional(),
  level: optString,
  explanation: optString,
  sourceNote: optString,
  answer: optString,
});
const UpdateItemsInput = z.object({
  ids: field.ids("Soru seçin."),
  set: PatchInput.nullish().transform((p) => p ?? {}),
});
const DeleteItemsInput = z.object({ ids: field.ids("Soru seçin.") });

/** Düzenlenebilir alanları doğrular; yalnızca gönderilen alanları döndürür (cevap türe göre ayrıca denetlenir). */
function cleanPatch(p: z.output<typeof PatchInput>): Patch {
  const out: Patch = {};
  if (p.archived !== undefined) out.archivedAt = p.archived ? new Date() : null;
  if (p.approved === true) Object.assign(out, { needsReview: false, agentFilled: "" });
  if (p.subject !== undefined) {
    out.subject = str(p.subject, 60);
    if (!out.subject) throw invalid("Ders boş olamaz.");
  }
  if (p.topic !== undefined) out.topic = str(p.topic, 120);
  if (p.grade !== undefined) out.grade = str(p.grade, 20);
  if (p.difficulty !== undefined) out.difficulty = p.difficulty;
  if (p.level !== undefined) out.level = normalizeLevel(p.level);
  if (p.explanation !== undefined) out.explanation = cleanExplanation(p.explanation);
  if (p.sourceNote !== undefined) out.sourceNote = cleanSourceNote(p.sourceNote);
  return out;
}

/**
 * Yazılan soruyu günceller. image: yeni görsel; "remove" görseli kaldırır; undefined görsele dokunmaz.
 * Kesilmiş soruların içeriği görseldedir; onlar yalnızca etiket ve cevapla (updateItems) düzenlenir.
 */
export async function updateWrittenItem(ownerId: string, id: string, meta: unknown, image?: Uint8Array | "remove") {
  const { explanation, sourceNote, ...tags } = parse(WrittenExtraInput.omit({ agentNote: true, basis: true, answerBy: true }), meta);
  const it = await prisma.questionItem.findFirst({ where: { id, ownerId, withdrawnByAuthorAt: null }, select: { id: true, content: true, imageKey: true } });
  if (!it) throw notFound("Soru bulunamadı.");
  if (!it.content) throw invalid("Kesilmiş sorunun içeriği görseldedir; yalnızca etiketleri düzenlenebilir.");
  const img = image instanceof Uint8Array ? image : null;
  if (img) checkImages([img]);
  const hasImage = img ? true : image === "remove" ? false : !!it.imageKey;
  const w = cleanWritten(meta, hasImage);
  const canon = await canonizer(ownerId);
  const linked = canon(tags);
  await canon.flush();
  const extra = { explanation, sourceNote };
  const [key] = img ? await storeImages(ownerId, [img]) : [image === "remove" ? "" : it.imageKey];
  try {
    await prisma.questionItem.update({
      where: { id: it.id },
      data: { ...tags, ...linked, ...extra, searchText: searchOf(linked, w.text, extra.sourceNote), type: w.type, content: JSON.stringify(w.content), text: w.text, answer: w.answer, imageKey: key },
    });
  } catch (e) {
    if (img) await removeFiles(ownerId, [key]);
    throw e;
  }
  if (it.imageKey && key !== it.imageKey) await removeFiles(ownerId, [it.imageKey]);
  return { id: it.id };
}

/** Düzenleme ekranı için yazılan soru; kesilmiş ya da başka kurumun sorusunda null. */
export async function findWrittenItem(ownerId: string, id: string) {
  const it = await prisma.questionItem.findFirst({
    where: { id, ownerId, withdrawnByAuthorAt: null },
    select: {
      id: true, type: true, content: true, answer: true, subject: true, topic: true, grade: true, difficulty: true, level: true, imageKey: true,
      explanation: true, sourceNote: true,
    },
  });
  const content = parseContent(it?.content);
  if (!it || !content) return null;
  const { imageKey, content: _raw, ...rest } = it;
  void _raw;
  return { ...rest, stem: content.stem, options: content.options ?? [], hasImage: !!imageKey };
}

/**
 * Seçili soruların alanlarını toplu günceller; başka kurumun soruları atlanır.
 * Cevap her sorunun türüne göre denetlenir: ör. toplu "C" yalnızca çoktan seçmelilere (şık sayısı yetiyorsa) yazılır.
 * Boşluk doldurma ve açık uçlunun cevabı buradan değişmez (serbest metindir; yazma ekranında düzenlenir).
 */
export async function updateItems(ownerId: string, input: unknown) {
  const { ids, set: p } = parse(UpdateItemsInput, input);
  const data = cleanPatch(p);
  const hasAnswer = p.answer !== undefined;
  if (!Object.keys(data).length && !hasAnswer) throw invalid("Değiştirilecek alan yok.");
  const where = { ownerId, id: { in: ids }, withdrawnByAuthorAt: null };
  let updated = 0;
  if (Object.keys(data).length) updated = (await prisma.questionItem.updateMany({ where, data })).count;
  if ("subject" in data || "topic" in data || "grade" in data || "sourceNote" in data) {
    const canon = await canonizer(ownerId);
    const rows = await prisma.questionItem.findMany({ where, select: { id: true, subject: true, grade: true, topic: true, text: true, sourceNote: true } });
    const updates = rows.map((r) => {
      const c = canon(r);
      return { id: r.id, data: { ...c, searchText: searchOf(c, r.text, r.sourceNote) } };
    });
    await canon.flush();
    if (updates.length) await prisma.$transaction(updates.map((u) => prisma.questionItem.update({ where: { id: u.id }, data: u.data })));
  }
  if (!hasAnswer) return { updated, skipped: 0 };

  const raw = p.answer;
  const rows = await prisma.questionItem.findMany({ where, select: { id: true, type: true, content: true } });
  const groups = new Map<string, string[]>();
  let skipped = 0;
  for (const r of rows) {
    const t = isQuestionType(r.type) ? r.type : "MC";
    const value = t === "MC" || t === "TF" ? normalizeAnswer(t, raw, parseContent(r.content)?.options?.length) : "";
    if (t === "FILL" || t === "OPEN" || (String(raw ?? "").trim() && !value)) {
      skipped++;
      continue;
    }
    groups.set(value, [...(groups.get(value) ?? []), r.id]);
  }
  for (const [answer, list] of groups) await prisma.questionItem.updateMany({ where: { ownerId, id: { in: list } }, data: { answer } });
  if (!Object.keys(data).length && skipped === rows.length && rows.length)
    throw invalid(rows.length === 1 ? "Bu cevap sorunun türüne uymuyor." : `Bu cevap seçili soruların türüne uymuyor (${QUESTION_TYPES.MC.label.toLocaleLowerCase("tr")} sorulara uygulanır).`);
  return { updated: Math.max(updated, rows.length - skipped), skipped };
}

/** Seçili soruları ve görsellerini siler. */
export async function deleteItems(ownerId: string, input: unknown) {
  const { ids } = parse(DeleteItemsInput, input);
  const where = { ownerId, id: { in: ids }, withdrawnByAuthorAt: null };
  const [rows] = await prisma.$transaction([
    prisma.questionItem.findMany({ where, select: { imageKey: true, publication: { select: { imageKey: true } } } }),
    prisma.questionItem.deleteMany({ where }),
  ]);
  await removeFiles(ownerId, rows.flatMap((r) => [r.imageKey, r.publication?.imageKey ?? ""]));
  return { deleted: rows.length };
}
