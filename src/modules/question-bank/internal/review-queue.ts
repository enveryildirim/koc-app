import { prisma } from "@/shared/db";
import { similarForItems } from "./similar";
import { whereOf, type ItemFilter } from "./list-items";

/** Onay kuyruğundaki gruplar (`?review=`). */
export const REVIEW_GROUPS = {
  tekrar: "Havuzda aynısı var",
  not: "Agent notu var",
  cozdu: "Anahtarsız, agent çözdü",
  cevap: "Cevabı eksik",
  temiz: "Sorunsuz görünen",
} as const;
export type ReviewGroup = keyof typeof REVIEW_GROUPS;
export const isReviewGroup = (v: unknown): v is ReviewGroup => typeof v === "string" && v in REVIEW_GROUPS;

/**
 * Onay bekleyen sorular, süzgece uyanların tümü (sayfasız), gruplara ayrılmış: havuzda aynısı olan, agent notu olan,
 * kaynağında cevap anahtarı olmayıp cevabını agent'ın çözdüğü, cevabı eksik ve bunların hiçbiri olmayan ("sorunsuz görünen"). Bir soru birden fazla grupta olabilir (temiz hariç).
 * Öğretmen önce sorunlu grupları inceler, sorunsuzları toplu onaylar.
 */
export async function reviewQueue(ownerId: string, f: ItemFilter = {}) {
  const rows = await prisma.questionItem.findMany({
    where: whereOf(ownerId, { ...f, review: true, archived: false }),
    orderBy: [{ createdAt: "desc" }, { page: "asc" }],
    select: { id: true, agentNote: true, answer: true, type: true, basis: true, answerBy: true },
  });
  const sim = await similarForItems(ownerId, rows.map((r) => r.id));
  const groups: Record<ReviewGroup, string[]> = { tekrar: [], not: [], cozdu: [], cevap: [], temiz: [] };
  for (const r of rows) {
    const same = sim.get(r.id)?.some((h) => h.kind === "same") ?? false;
    const noted = !!r.agentNote.trim();
    const noAnswer = !r.answer && r.type !== "OPEN";
    // Kaynakta anahtar yoktu (ya da soru elle kesilmişti), cevabı agent çözdü: öğretmen cevabı kontrol etmeli
    const solved = (r.basis === "transcribed" || !r.basis) && r.answerBy === "agent" && !noAnswer;
    if (same) groups.tekrar.push(r.id);
    if (noted) groups.not.push(r.id);
    if (solved) groups.cozdu.push(r.id);
    if (noAnswer) groups.cevap.push(r.id);
    if (!same && !noted && !solved && !noAnswer) groups.temiz.push(r.id);
  }
  return { total: rows.length, ids: rows.map((r) => r.id), groups };
}
