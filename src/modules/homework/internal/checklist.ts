import { prisma } from "@/shared/db";
import { conflict, invalid, notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { ITEMS_MAX } from "../labels";
import { assertKindAllowed, assertTeaches, dueDay, findHomework, homeworkStudentIds, itemText, itemTexts, ownHomework, type Opts } from "./homework";

/*
 * Yapılacaklar listesi ve işin sonraki kontrole devamı. Devam, öncekine bağlı (`seriesId`, `round`) yeni bir ödevdir: her hafta
 * kendi tarihi ve durumuyla kalır, raporlar onu ayrı ödev gibi okur (notes/odev-devam-ve-liste.md).
 */

const FULL = `Bir ödevde en fazla ${ITEMS_MAX} madde olabilir.`;

/** Liste taşıyabilen, öğretmense kendi dersinin ödevi. */
async function editable(ownerId: string, id: string, opts: Opts) {
  const hw = await ownHomework(ownerId, id);
  await assertTeaches(ownerId, opts, hw.classroomId, hw.subject);
  if (hw.kind === "MEMORIZATION") throw invalid("Ezber parçası devam ettirilmez, yapılacaklar listesi olmaz.");
  return hw;
}

/** Ödeve madde ekler. Gövde: { text } */
export async function addHomeworkItem(ownerId: string, id: string, input: unknown, opts: Opts = {}) {
  const { text } = parse(z.object({ text: itemText }), input);
  const hw = await editable(ownerId, id, opts);
  return prisma.$transaction(async (tx) => {
    const { _count, _max } = await tx.homeworkItem.aggregate({ where: { homeworkId: hw.id }, _count: true, _max: { order: true } });
    if (_count >= ITEMS_MAX) throw invalid(FULL);
    return tx.homeworkItem.create({ data: { homeworkId: hw.id, text, order: (_max.order ?? -1) + 1 }, select: { id: true, text: true } });
  });
}

/** Maddeyi ve işaretlerini siler; işin önceki kontrollerindeki kopyası kalır. */
export async function deleteHomeworkItem(ownerId: string, id: string, itemId: string, opts: Opts = {}) {
  const hw = await editable(ownerId, id, opts);
  const { count } = await prisma.homeworkItem.deleteMany({ where: { id: itemId, homeworkId: hw.id } });
  if (!count) throw notFound("Madde bulunamadı.");
}

const CheckInput = z.object({ itemId: z.string("Madde bulunamadı."), studentId: z.string("Öğrenci bulunamadı."), done: z.boolean("Geçersiz istek.") });

/** Bir öğrencinin maddesini bitti / bitmedi işaretler. Öğrencinin ödev durumu değişmez; onu hoca verir. */
export async function setHomeworkCheck(ownerId: string, id: string, input: unknown, opts: Opts = {}) {
  const { itemId, studentId, done } = parse(CheckInput, input);
  const hw = await editable(ownerId, id, opts);
  if (!(await prisma.homeworkItem.count({ where: { id: itemId, homeworkId: hw.id } }))) throw notFound("Madde bulunamadı.");
  if (!(await homeworkStudentIds(ownerId, hw, [studentId])).has(studentId)) throw invalid("Öğrenci bu ödevde değil.");
  if (done) await prisma.homeworkItemCheck.upsert({ where: { itemId_studentId: { itemId, studentId } }, update: {}, create: { itemId, studentId } });
  else await prisma.homeworkItemCheck.deleteMany({ where: { itemId, studentId } });
}

const ContinueInput = z.object({
  dueDate: dueDay,
  studentIds: field.ids("Devam edecek en az bir öğrenci seçin."),
  items: itemTexts,
});

/**
 * İşi seçilen öğrenciler için yeni teslim gününe devam ettirir: maddeler işaretleriyle kopyalanır, yeni maddeler sona eklenir,
 * durumlar "Bekliyor" başlar. Bu kontrolün durumları ve işaretleri olduğu gibi kalır. Öğrenci bir kontrolden bir kez devam eder.
 */
export async function continueHomework(ownerId: string, id: string, input: unknown, opts: Opts = {}) {
  const { dueDate, studentIds, items } = parse(ContinueInput, input);
  const hw = await editable(ownerId, id, opts);
  await assertKindAllowed(ownerId, hw.kind);
  if (dueDate <= hw.dueDate) throw invalid("Yeni teslim tarihi bu kontrolün tarihinden sonra olmalı.");
  const chosen = new Set(studentIds);
  const roster = (await findHomework(ownerId, hw.id))?.roster ?? [];
  if (roster.filter((r) => chosen.has(r.student.id)).length !== chosen.size) throw invalid("Seçilen öğrencilerden biri bu ödevde değil. Sayfayı yenileyip yeniden seçin.");
  const seriesId = hw.seriesId ?? hw.id;
  return prisma.$transaction(async (tx) => {
    // Önce yazma: aynı anda gelen ikinci istek burada bekler ve aşağıdaki denetime takılır
    await tx.homework.update({ where: { id: hw.id }, data: { seriesId } });
    const already = await tx.homeworkStatus.count({ where: { studentId: { in: [...chosen] }, homework: { seriesId, round: { gt: hw.round } } } });
    if (already) throw conflict("Seçilen öğrencilerden biri zaten devam ettirilmiş. Sayfayı yenileyin.");
    const old = await tx.homeworkItem.findMany({ where: { homeworkId: hw.id }, orderBy: { order: "asc" }, include: { checks: true } });
    if (old.length + items.length > ITEMS_MAX) throw invalid(FULL);
    const next = await tx.homework.create({
      data: {
        ownerId, classroomId: hw.classroomId, subject: hw.subject, subjectId: hw.subjectId, title: hw.title, description: hw.description,
        kind: hw.kind, planItemId: hw.planItemId, planTopic: hw.planTopic, dueDate, seriesId, round: hw.round + 1,
        individual: hw.individual || chosen.size < roster.length,
        statuses: { create: [...chosen].map((studentId) => ({ studentId })) },
        items: {
          create: [
            ...old.map((i, order) => ({
              text: i.text, order,
              checks: { create: i.checks.filter((c) => chosen.has(c.studentId)).map(({ studentId, doneAt }) => ({ studentId, doneAt })) },
            })),
            ...items.map((text, i) => ({ text, order: old.length + i })),
          ],
        },
      },
      select: { id: true },
    });
    return { id: next.id, students: chosen.size };
  });
}
