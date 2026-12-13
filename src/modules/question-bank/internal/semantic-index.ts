import { prisma } from "@/shared/db";
import { packQuestionVector, semanticDocument, semanticDocumentFields } from "./semantic-documents";
import { embedQuestionTexts, SEMANTIC_VERSION, semanticEnabled, warmSearchModel } from "./semantic-model";

const eligible = {
  archivedAt: null,
  needsReview: false,
  withdrawnByAuthorAt: null,
  OR: [{ text: { not: "" } }, { content: { not: "" } }, { transcript: { not: "" } }],
};
const BATCH_SIZE = 16;
const INTERVAL = 5 * 60_000;
const processState = globalThis as typeof globalThis & { questionSemanticIndexStarted?: boolean };

/** İndeks başlangıçta ve beş dakikada bir güncellenir. Sorgu sırasında soru vektörü üretilmez. */
export function startQuestionSemanticIndex() {
  if (!semanticEnabled() || processState.questionSemanticIndexStarted) return;
  processState.questionSemanticIndexStarted = true;
  const refresh = async () => {
    try {
      const count = await indexQuestionDocuments();
      if (count) console.log(`[anlam araması] ${count} soru indekslendi.`);
    } catch (error) {
      console.error("[anlam araması] İndeks güncellenemedi.", error);
    } finally {
      setTimeout(refresh, INTERVAL).unref();
    }
  };
  void refresh();
}

async function indexQuestionDocuments() {
  let after = "";
  let count = 0;
  let prepared = false;
  for (;;) {
    const rows = await prisma.questionItem.findMany({
      where: { ...eligible, id: { gt: after } },
      orderBy: { id: "asc" },
      take: BATCH_SIZE,
      select: { ...semanticDocumentFields, embedding: { select: { version: true, contentHash: true } } },
    });
    if (!rows.length) return count;
    after = rows[rows.length - 1].id;

    if (!prepared) {
      await warmSearchModel();
      prepared = true;
    }
    const pending = rows.flatMap((row) => {
      const doc = semanticDocument(row);
      if (!doc || (row.embedding?.version === SEMANTIC_VERSION && row.embedding.contentHash === doc.hash)) return [];
      return [{ id: row.id, ...doc }];
    });
    if (!pending.length) continue;
    const vectors = await embedQuestionTexts(pending.map((row) => row.text), "passage");
    if (!vectors) throw new Error("Anlam araması modeli hazırlanamadı.");
    const written = await prisma.$transaction(async (tx) => {
      const current = await tx.questionItem.findMany({
        where: { ...eligible, id: { in: pending.map((row) => row.id) } },
        select: semanticDocumentFields,
      });
      const hashes = new Map(current.map((row) => [row.id, semanticDocument(row)?.hash]));
      const valid = pending.flatMap((row, i) => hashes.get(row.id) === row.hash
        ? [{ questionId: row.id, version: SEMANTIC_VERSION, contentHash: row.hash, vector: packQuestionVector(vectors[i]) }]
        : []);
      for (const { questionId, ...fields } of valid) {
        await tx.questionEmbedding.upsert({ where: { questionId }, create: { questionId, ...fields }, update: fields });
      }
      return valid.length;
    });
    count += written;
  }
}
