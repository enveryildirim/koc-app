import { prisma } from "@/shared/db";
import { alignNames, backfillCatalog, catalogOwners, rekeyCatalog, unlinkedCount } from "../prisma/catalog-backfill";

/**
 * Açılışta ders kataloğu bağlarını tamamlar (prisma/catalog-backfill.ts):
 * - Katalog anahtarları güncel karşılaştırma kuralına göre yeniden hesaplanır; yeni kurala göre aynı sayılan kayıtlar birleşir.
 * - Bağlı kayıtların adı katalogdakinden farklıysa (katalogda ad değişirken yansıtma yarım kalmış) katalogdaki ada eşitlenir.
 * - Kataloğa bağlanmamış kayıt varsa (katalogdan önceki veri, ya da eski bir yoldan yazılmış kayıt) doldurma çalışır. Üretim imajında tsx yok; migrate deploy'dan sonra elle betik çalıştırmak
 * gerekmesin diye buradadır. Hata sunucuyu durdurmaz, günlüğe yazılır.
 */
export async function completeCatalog() {
  try {
    const owners = await prisma.subject.findMany({ select: { ownerId: true }, distinct: ["ownerId"] });
    for (const { ownerId } of owners) {
      const rekeyed = await rekeyCatalog(prisma, ownerId, (l) => console.log(`[katalog] ${l.trim()}`));
      if (rekeyed) console.log(`[başlangıç] Anahtarı güncellenen / birleşen katalog kaydı ve taşınan bağ: ${rekeyed}`);
      const aligned = await alignNames(prisma, ownerId);
      if (aligned) console.log(`[başlangıç] Katalogdaki adla eşitlenen kayıt: ${aligned}`);
    }
    const n = await unlinkedCount(prisma);
    if (!n) return;
    console.log(`[başlangıç] Ders kataloğuna bağlanmamış ${n} kayıt var; bağlanıyor.`);
    for (const ownerId of await catalogOwners(prisma)) {
      await backfillCatalog(prisma, ownerId, { apply: true, log: (l) => (l.includes("!") || l.includes("→") || l.includes("eşitlenen")) && console.log(`[katalog] ${l.trim()}`) });
    }
    console.log(`[başlangıç] Ders kataloğu tamam; bağsız kalan: ${await unlinkedCount(prisma)}.`);
  } catch (e) {
    console.error("[başlangıç] Ders kataloğu doldurulamadı:", e);
  }
}
