import { prisma } from "@/shared/db";
import { matchOutcome, subjectKey, topicKey } from "@/modules/curriculum";
import { curriculumOutcomes } from "@/modules/curriculum/server";
import { catalogResolver } from "@/modules/catalog/server";

type Tags = { subject: string; grade: string; topic: string };

/**
 * Yazılış birleştirici: (ders, düzey, konu) → { subject, subjectId, grade, levelId, topic, curriculumTopicId }. Bir istek boyunca tek sorgu takımı.
 * - Ders ve düzey ders kataloğuna bağlanır (catalog); ad katalogdaki yazılıştır ("ilmihal" → "İlmihal"). Katalogda yoksa
 *   yazıldığı gibi açılır. Yeni açılanlar `flush()` ile yazılır: dönen değerler kaydedilmeden önce çağrılmalı.
 * - Konu: müfredat satırına bağlanırsa oradaki yazılış (kazanım bağı da kurulur); bağlanmazsa aynı derste havuzda
 *   en sık kullanılan yazılış ("kesirler" → "Kesirler"). Karşılaştırma büyük/küçük harf, şapka ve noktalama gözetmez.
 */
export async function canonizer(ownerId: string) {
  const [rows, used, catalog] = await Promise.all([
    curriculumOutcomes(ownerId),
    prisma.questionItem.groupBy({ by: ["subject", "topic"], where: { ownerId }, _count: { _all: true } }),
    catalogResolver(ownerId),
  ]);
  // Eşit sayıda kullanılan iki yazılıştan büyük harfle başlayan seçilir
  const byUse = [...used].sort((x, y) => y._count._all - x._count._all || (/^\p{Lu}/u.test(y.topic) ? 1 : 0) - (/^\p{Lu}/u.test(x.topic) ? 1 : 0));
  const topics = new Map<string, string>();
  for (const u of byUse) {
    const k = `${subjectKey(u.subject)}|${topicKey(u.topic)}`;
    if (u.topic && !topics.has(k)) topics.set(k, u.topic);
  }
  const canon = (t: Tags) => {
    const s = catalog.subject(t.subject);
    const l = catalog.level(t.grade);
    const subject = s?.name ?? t.subject;
    const grade = l?.name ?? "";
    const r = matchOutcome(rows, { subject, grade, topic: t.topic });
    const topic = r?.topic ?? (t.topic ? (topics.get(`${subjectKey(subject)}|${topicKey(t.topic)}`) ?? t.topic) : "");
    return { subject, subjectId: s?.id ?? null, grade, levelId: l?.id ?? null, topic, curriculumTopicId: r?.id ?? null };
  };
  return Object.assign(canon, { flush: catalog.flush, subjectName: catalog.subjectName, levelName: catalog.levelName });
}
