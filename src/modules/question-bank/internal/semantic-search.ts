import { prisma } from "@/shared/db";
import { formulaSearch, searchKey } from "../written";
import { searchBankPickerItems } from "./for-exams";
import { whereOf, type ItemFilter } from "./list-items";
import { questionVectorScore, semanticDocument, semanticDocumentFields } from "./semantic-documents";
import { embedQuestionTexts, SEMANTIC_VERSION } from "./semantic-model";
import { meaningRanker } from "./semantic-ranking";

export type MeaningSearchStatus = "ranked" | "preparing" | "literal";
const SEMANTIC_RESULT_LIMIT = 40;
const MIN_SCORE = 0.76;

/** Kelime eşleşmelerini koru. Anlam sonuçlarını erişilebilir ve güncel sorular arasından tamamla. */
export async function meaningSearchFilter(ownerId: string, filter: ItemFilter): Promise<{ filter: ItemFilter; status: MeaningSearchStatus }> {
  const query = filter.q?.trim().slice(0, 200) ?? "";
  const term = searchKey(query);
  const only = filter.only && new Set(filter.only);
  const except = new Set(filter.except);
  const included = (id: string) => (!only || only.has(id)) && !except.has(id);
  const restrict = (rank: string[]): ItemFilter => ({
    ...filter, q: undefined, only: rank.filter(included), rank,
  });
  if (!term || formulaSearch(query) || /^\d+(?: \d+)*$/.test(term)) {
    const ids = await searchBankPickerItems(ownerId, query, filter.subject ?? "", filter.grade ?? "");
    return { filter: restrict(ids), status: "literal" };
  }

  try {
    const vectors = await embedQuestionTexts([query], "query");
    if (!vectors) return { filter, status: "preparing" };
    const [vector] = vectors;
    const scoreOf = meaningRanker(query);
    const where = whereOf(ownerId, { ...filter, q: undefined, only: undefined, except: undefined });
    const exactRows = await prisma.questionItem.findMany({
      where: { ...where, searchText: { contains: term } },
      select: { id: true },
      orderBy: [{ createdAt: "desc" }, { page: "asc" }, { id: "asc" }],
    });
    const exact = new Set(exactRows.map(({ id }) => id).filter(included));
    const closest: { id: string; score: number }[] = [];
    let checked = 0;
    let after = "";
    for (;;) {
      const rows = await prisma.questionItem.findMany({
        where: { ...where, id: { gt: after }, embedding: { is: { version: SEMANTIC_VERSION } } },
        orderBy: { id: "asc" },
        take: 500,
        select: { ...semanticDocumentFields, embedding: { select: { contentHash: true, vector: true } } },
      });
      if (!rows.length) break;
      after = rows[rows.length - 1].id;
      for (const row of rows) {
        if (!included(row.id) || !row.embedding) continue;
        const doc = semanticDocument(row);
        if (!doc || doc.hash !== row.embedding.contentHash) continue;
        checked++;
        if (exact.has(row.id)) continue;
        const cosine = questionVectorScore(vector, row.embedding.vector);
        if (cosine >= MIN_SCORE) closest.push({ id: row.id, score: scoreOf(cosine, doc.text) });
      }
      closest.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
      closest.length = Math.min(closest.length, SEMANTIC_RESULT_LIMIT);
    }
    return { filter: restrict([...exact, ...closest.map(({ id }) => id)]), status: checked ? "ranked" : "preparing" };
  } catch (error) {
    console.error("[anlam araması] Sorgu kelime aramasıyla sürdürüldü.", error);
    return { filter, status: "preparing" };
  }
}
