import { prisma } from "@/shared/db";
import { alignNames, backfillCatalog, catalogOwners, rekeyCatalog, unlinkedCount } from "../prisma/catalog-backfill";

/**
 * Açılışta ders kataloğu bağlarını tamamlar (prisma/catalog-backfill.ts):
 * - Katalog anahtarları güncel karşılaştırma kuralına göre yeniden hesaplanır; yeni kurala göre aynı sayılan kayıtlar birleşir.
 * - Bağlı kayıtların adı katalogdakinden farklıysa (katalogda ad değişirken yansıtma yarım kalmış) katalogdaki ada eşitlenir.
 * - Kataloğa bağlanmamış kayıt varsa (katalogdan önceki veri, ya da eski bir yoldan yazılmış kayıt) doldurma çalışır. Üretim imajında tsx yok; migrate deploy'dan sonra elle betik çalıştırmak
 * gerekmesin diye buradadır. Hata sunucuyu durdurmaz, günlüğe yazılır.
 */
/**
 * Açılışta soru havuzlarını toparlar: kazanım bağları ve arama anahtarı yenilenir (tidyBank), parmak izi olmayan eski
 * kesilmiş soruların görsel parmak izi hesaplanır. Eskiden havuz sayfası her açılışta yapıyordu; sayfa artık yalnızca okur.
 */
export async function tidyQuestionBanks() {
  try {
    const { hashMissingImages, tidyBank } = await import("@/modules/question-bank/server");
    const owners = await prisma.questionItem.findMany({ select: { ownerId: true }, distinct: ["ownerId"] });
    for (const { ownerId } of owners) {
      const tidied = await tidyBank(ownerId);
      const hashed = await hashMissingImages(ownerId, 5000);
      if (tidied || hashed) console.log(`[başlangıç] Soru havuzu: ${tidied} soru toparlandı, ${hashed} görselin parmak izi hesaplandı.`);
    }
  } catch (e) {
    console.error("[başlangıç] Soru havuzu toparlanamadı:", e);
  }
}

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

/**
 * Açılışta eski düz metin bağlantı anahtarlarını (giriş linki, veli bağlantısı, çözüm QR'ı) özet + şifreli kopyaya taşır
 * ve düz metni boşaltır (shared/secret-token). Her tabloyu sahibi olan modül yazar. Bağlantılar ve basılı QR'lar aynen
 * çalışmaya devam eder; taşınacak kayıt yoksa yalnızca birkaç sorgu yapar. Hata sunucuyu durdurmaz.
 */
export async function sealLegacyTokens() {
  try {
    const [{ sealLegacyAccessLinks }, { sealLegacyParentLinks }, { sealLegacySolutionTokens }] = await Promise.all([
      import("@/modules/identity/server"), import("@/modules/reporting/server"), import("@/modules/exams/server"),
    ]);
    const count = (await sealLegacyAccessLinks()) + (await sealLegacyParentLinks()) + (await sealLegacySolutionTokens());
    if (count) console.log(`[başlangıç] ${count} bağlantı anahtarı şifreli saklamaya taşındı.`);
  } catch (e) {
    console.error("[başlangıç] Bağlantı anahtarları taşınamadı:", e);
  }
}
