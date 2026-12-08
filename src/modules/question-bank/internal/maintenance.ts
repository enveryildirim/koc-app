import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { getFile } from "@/shared/storage";
import { imageHash } from "./image-hash";
import { canonizer } from "./canonizer";
import { searchOf } from "./item-fields";

/**
 * Havuzu toparlar (müfredat ya da katalog değişince ve sunucu açılışında çağrılır; sayfa açılışında değil): ders ve konu yazılışlarını birleştirir, kazanım bağını yeniler (müfredat sonradan
 * yüklendiyse bağlanır, satırı silinirse boşalır), arama anahtarını günceller. Yalnızca değişen sorular yazılır; sayısını döndürür.
 */
export function tidyBank(ownerId: string, tx?: Prisma.TransactionClient) {
  return tx ? tidyBankRows(ownerId, tx) : prisma.$transaction((db) => tidyBankRows(ownerId, db), { timeout: 30_000 });
}

async function tidyBankRows(ownerId: string, tx: Prisma.TransactionClient) {
  const [canon, items] = await Promise.all([
    canonizer(ownerId, tx),
    tx.questionItem.findMany({ where: { ownerId }, select: { id: true, subject: true, subjectId: true, grade: true, levelId: true, topic: true, text: true, sourceNote: true, curriculumTopicId: true, searchText: true } }),
  ]);
  const updates = items.flatMap((it) => {
    // Kataloğa bağlı soruda ad katalogdan gelir (ders ya da düzey katalogda yeniden adlandırılmış olabilir)
    const c = canon({ ...it, subject: canon.subjectName(it.subjectId) ?? it.subject, grade: canon.levelName(it.levelId) ?? it.grade });
    const searchText = searchOf(c, it.text, it.sourceNote);
    const same =
      c.subject === it.subject && c.subjectId === it.subjectId && c.grade === it.grade && c.levelId === it.levelId &&
      c.topic === it.topic && c.curriculumTopicId === it.curriculumTopicId && searchText === it.searchText;
    return same ? [] : [{ id: it.id, data: { ...c, searchText } }];
  });
  await canon.flush();
  for (const update of updates) await tx.questionItem.update({ where: { id: update.id }, data: update.data });
  return updates.length;
}

/**
 * Parmak izi olmayan kesilmiş sorular için parmak izi hesaplar (bu özellikten önce kesilenler). Sunucu açılışında çağrılır;
 * bir seferde en fazla `limit` soru (görsel okuma maliyetli). Hesaplanan sayıyı döndürür.
 */
export async function hashMissingImages(ownerId: string, limit = 100) {
  const rows = await prisma.questionItem.findMany({ where: { ownerId, content: "", imageKey: { not: "" }, imageHash: "" }, select: { id: true, imageKey: true }, take: limit });
  let n = 0;
  for (const r of rows) {
    const f = await getFile(ownerId, r.imageKey).catch(() => null);
    // Görsel okunamazsa "-" yazılır, her açılışta yeniden denenmez
    const h = f ? await imageHash(new Uint8Array(f.data)) : "";
    await prisma.questionItem.update({ where: { id: r.id }, data: { imageHash: h || "-" } });
    if (h) n++;
  }
  return n;
}
