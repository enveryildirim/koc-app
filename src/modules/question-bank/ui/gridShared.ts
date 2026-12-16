import type { QuestionContent } from "../index";

export type GridItem = {
  id: string;
  subject: string;
  topic: string;
  grade: string;
  difficulty: number;
  level: string;
  answer: string;
  origin: string;
  page: number | null;
  source: { name: string } | null;
  type: string;
  /** Yazılan soruda içerik; kesilmiş soruda null (içerik görseldedir) */
  content: QuestionContent | null;
  hasImage: boolean;
  archived: boolean;
  generalPublished: boolean;
  fromPersonal: boolean;
  /** Yapay zekâ ile eklendi, öğretmen henüz onaylamadı (havuzda ve sınav kurarken görünmez) */
  needsReview: boolean;
  /** Agent'ın emin olmadığı noktalar (yapay zekâ sorusunda; boş = not yok) */
  agentNote: string;
  /** Yapay zekâ ile ekleyen ya da son değiştiren bağlantı: "onaylayan · istemci" (boş = bilinmiyor / elle) */
  aiBy: string;
  /** Yapay zekâ sorusunun nasıl yapıldığı (BASIS); elle girilende boş */
  basis: string;
  /** Yapay zekâ sorusunda cevabın kaynağı: key (kaynağın anahtarı) | agent (agent çözdü) */
  answerBy: string;
  /** Kesilmiş sorunun yazıya geçirilmiş metni (arama ve benzerlik için; yoksa null) */
  transcript: QuestionContent | null;
  /** Metni kim çıkardı: AI | MANUAL */
  transcriptBy: string;
  /** Bağlı müfredat satırının kazanımı (yoksa null) */
  outcome: { code: string; text: string; unit: string } | null;
  /** Çözüm / açıklama (boş = yazılmamış) */
  explanation: string;
  /** Kaynak notu (kitap / yayın / sayfa) */
  sourceNote: string;
};

export const API = "/api/org/question-bank/questions";
export type BulkResult = { updated?: number; skipped?: number };

/** "9" → "9. sınıf"; "Seviye-2", "LGS" olduğu gibi */
export const gradeLabel = (g: string) => (/^\d+$/.test(g) ? `${g}. sınıf` : g);

export const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" });
export const lower = (s: string) => s.toLocaleLowerCase("tr-TR");
