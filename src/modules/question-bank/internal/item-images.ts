import { prisma } from "@/shared/db";
import { invalid, notFound } from "@/shared/errors";
import { getFile, putFile, removeFiles, sniff } from "@/shared/storage";
import { LIMITS } from "../index";

export function checkImages(images: (Uint8Array | null)[]) {
  images.forEach((b, i) => {
    if (!b) return;
    const at = images.length > 1 ? `${i + 1}. soru: ` : "";
    const k = sniff(b);
    if (!k || k === "pdf") throw invalid(`${at}Soru görseli PNG, JPG ya da WEBP olmalı.`);
    if (b.length > LIMITS.cropMB * 1024 * 1024) throw invalid(`${at}Soru görseli en fazla ${LIMITS.cropMB} MB olabilir.`);
  });
}

/** Görselleri depoya yazar; null olanlar için "" döner. Hata olursa yazılanları geri siler. */
export async function storeImages(ownerId: string, images: (Uint8Array | null)[]) {
  const keys: string[] = [];
  try {
    for (const b of images) keys.push(b ? await putFile(ownerId, sniff(b) as "png", b) : "");
  } catch (e) {
    await removeFiles(ownerId, keys);
    throw e;
  }
  return keys;
}

/** Sorunun görseli. */
export async function itemImage(ownerId: string, id: string) {
  const it = await prisma.questionItem.findFirst({ where: { id, ownerId }, select: { imageKey: true } });
  const f = it?.imageKey ? await getFile(ownerId, it.imageKey) : null;
  if (!f) throw notFound("Görsel bulunamadı.");
  return f;
}
