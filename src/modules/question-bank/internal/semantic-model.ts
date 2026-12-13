import path from "node:path";
import type { FeatureExtractionPipeline } from "@huggingface/transformers";

const MODEL = "Xenova/multilingual-e5-small";
const REVISION = "47e7f554d04b0779fbadcc680936cb21826ba3ec";
export const SEMANTIC_VERSION = `e5-small:${REVISION}:q8:passage-1`;
export const SEMANTIC_DIMENSIONS = 384;
export const semanticEnabled = () => process.env.QUESTION_SEMANTIC_SEARCH === "1";

const globalModel = globalThis as typeof globalThis & {
  questionSearchModel?: FeatureExtractionPipeline;
  questionSearchModelLoading?: Promise<FeatureExtractionPipeline>;
};

/** Sunucu yalnızca model dosyalarını indirir. Sorgu ve soru metni yerel CPU'da işlenir. */
export async function warmSearchModel() {
  if (globalModel.questionSearchModel) return globalModel.questionSearchModel;
  globalModel.questionSearchModelLoading ??= (async () => {
    const { pipeline } = await import("@huggingface/transformers");
    const fallbackCache = path.join(process.env.STORAGE_DIR ?? "storage", ".question-search-model");
    const cacheDir = path.resolve(process.env.QUESTION_SEARCH_MODEL_CACHE ?? fallbackCache);
    const model = await pipeline("feature-extraction", MODEL, {
      revision: REVISION,
      device: "cpu",
      dtype: "q8",
      cache_dir: cacheDir,
      session_options: { intraOpNumThreads: 2, interOpNumThreads: 1 },
    });
    globalModel.questionSearchModel = model;
    return model;
  })();
  try {
    return await globalModel.questionSearchModelLoading;
  } finally {
    globalModel.questionSearchModelLoading = undefined;
  }
}

/** Ortalama havuzlama ve L2 normalizasyonu E5 model kartındaki arama ayarlarıdır. */
export async function embedQuestionTexts(texts: string[], role: "query" | "passage") {
  const model = globalModel.questionSearchModel;
  if (!model) return null;
  const tensor = await model(texts.map((text) => `${role}: ${text}`), { pooling: "mean", normalize: true });
  if (!(tensor.data instanceof Float32Array) || tensor.dims[0] !== texts.length || tensor.dims[1] !== SEMANTIC_DIMENSIONS) {
    throw new Error("Anlam araması modeli beklenen boyutta çıktı vermedi.");
  }
  const values = tensor.data;
  return texts.map((_, i) => values.subarray(i * SEMANTIC_DIMENSIONS, (i + 1) * SEMANTIC_DIMENSIONS));
}
