/**
 * Aynı sınıfın aynı yıl aynı derse düşen iki yıllık planını birleştirme kuralı (istemci + sunucu güvenli, veritabanına dokunmaz).
 * Yazan: planning > mergeClassPlans ve prisma/catalog-merge.ts (katalog birleşmesi).
 */
import { foldName } from "@/modules/catalog";

export type MergePlan = {
  id: string;
  updatedAt: Date;
  items: { id: string; topic: string; unit: string; curriculumTopicId: string | null; doneDate: string | null; sessionId: string | null }[];
};

/** Kalacak plan: işlenmiş konusu çok olan, sonra konusu çok olan, sonra son güncellenen. */
export function pickKeptPlan<T extends MergePlan>(plans: T[]) {
  const done = (p: MergePlan) => p.items.filter((i) => i.doneDate).length;
  return [...plans].sort((a, b) => done(b) - done(a) || b.items.length - a.items.length || b.updatedAt.getTime() - a.updatedAt.getTime())[0];
}

/**
 * Silinecek planın satırlarını kalan planınkilerle eşler: önce aynı müfredat konusu, sonra aynı ünite + konu adı, sonra yalnızca konu adı
 * (yazılış farkı önemsiz). Her satır en fazla bir kez eşlenir.
 * - remap: silinecek satır → kalan satır (eşleşmeyen satır null; ona bağlı değerlendirme bağsız kalır, konu adı değerlendirmede yazılı)
 * - done: silinen satırda işlenmiş, kalan satırda işlenmemiş konular (işaret kalan satıra geçer)
 */
export function planMerge(kept: MergePlan, drop: MergePlan) {
  const used = new Set<string>();
  const take = (test: (i: MergePlan["items"][number]) => boolean) => {
    const hit = kept.items.find((i) => !used.has(i.id) && test(i));
    if (hit) used.add(hit.id);
    return hit;
  };
  const remap: Record<string, string | null> = {};
  const done: { id: string; doneDate: string; sessionId: string | null }[] = [];
  for (const d of drop.items) {
    const t = foldName(d.topic);
    const u = foldName(d.unit);
    const k =
      (d.curriculumTopicId ? take((i) => i.curriculumTopicId === d.curriculumTopicId) : undefined) ??
      take((i) => foldName(i.topic) === t && foldName(i.unit) === u) ??
      take((i) => foldName(i.topic) === t);
    remap[d.id] = k?.id ?? null;
    if (k && d.doneDate && !k.doneDate) done.push({ id: k.id, doneDate: d.doneDate, sessionId: d.sessionId });
  }
  return { remap, done, unmatched: Object.values(remap).filter((v) => v === null).length };
}
