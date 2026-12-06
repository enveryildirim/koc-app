/**
 * Yapay zekâ agent'ının (MCP) havuzdaki sorular üzerindeki bakım işi: eksiği olan soruların listesi ve eksik alanları doldurma.
 *
 * Kurallar (MCP.md > Bakım):
 * - Agent yalnızca BOŞ alanı doldurur; dolu alan (öğretmenin ya da kaynağın yazdığı) değişmez, sonuçta `kept` olarak döner.
 *   Değişiklik önerisi varsa agent notuna yazılır.
 * - Cevap, çözüm, konu ya da bilişsel düzey dolduran soru yeniden onaya düşer (needsReview); cevabı dolduran soru "agent çözdü"
 *   (answerBy = agent) olarak işaretlenir, öğretmen onay ekranında ayrı grupta görür.
 * - Kesilmiş sorunun metni (transcript) arama ve benzerlik içindir, soru onaya düşmez.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { invalid, notFound } from "@/shared/errors";
import { getFile } from "@/shared/storage";
import { normalizeLevel } from "@/shared/cognitive";
import { curriculumOutcomes } from "@/modules/curriculum/server";
import { countBlanks, isQuestionType, LIMITS, MAX_OPTIONS, normalizeAnswer, OPTION_LETTERS, parseContent, plainText, splitFill, TEXT_LIMITS, type QuestionContent } from "../index";
import { canonizer, cleanExplanation, NO_ANSWER, searchOf } from "./items";

/** Bakım listesinin durumları: hangi eksiğe göre süzülür. */
export const WORK_STATUSES = {
  no_answer: "Cevabı girilmemiş (açık uçlu hariç)",
  no_explanation: "Çözümü yazılmamış",
  no_topic: "Konusu girilmemiş",
  no_outcome: "Müfredattaki bir kazanıma bağlı değil",
  no_level: "Bilişsel düzeyi girilmemiş",
  untranscribed: "Kesilmiş (görsel) ve metni yazılmamış",
  agent_note: "Agent notu var",
} as const;
export type WorkStatus = keyof typeof WORK_STATUSES;

export type WorkFilter = {
  status?: WorkStatus;
  subject?: string;
  grade?: string;
  topic?: string;
  /** Bakım notu olan soruları da getir (varsayılan: getirme; agent bakıp dolduramadıysa bir daha önüne gelmez) */
  includeNoted?: boolean;
  /** Kesilmiş sorunun metni olsa da görselini ekle */
  images?: boolean;
  offset?: number;
  limit?: number;
};

const WORK_LIMIT = 20;

/**
 * Bakımda bırakılan notun başı. Agent bir soruya bakıp dolduramadığında (emin değil, okunamadı) not bu önekle eklenir ve soru bakım
 * listesinden çıkar; aktarım sırasında yazılmış notlar (öneksiz) soruyu listeden çıkarmaz.
 */
export const MAINTENANCE_NOTE = "Bakım notu:";

/**
 * Bakım listesi: süzgece uyan sorular (yeniden eskiye), onaylı ve onay bekleyenler birlikte, arşivdekiler hariç.
 * Kesilmiş sorularda görsel, metni yoksa (ya da `images`) base64 olarak eklenir. `total`: süzgece uyan bütün sorular.
 */
export async function workQueue(ownerId: string, f: WorkFilter = {}) {
  const where: Prisma.QuestionItemWhereInput = { ownerId, archivedAt: null, withdrawnByAuthorAt: null };
  const and: Prisma.QuestionItemWhereInput[] = [];
  if (f.subject) where.subject = f.subject;
  if (f.grade) where.grade = f.grade;
  if (f.topic) where.topic = f.topic;
  switch (f.status) {
    case "no_answer": and.push(NO_ANSWER); break;
    case "no_explanation": where.explanation = ""; break;
    case "no_topic": and.push({ topic: "" }); break;
    case "no_outcome": where.curriculumTopicId = null; break;
    case "no_level": where.level = ""; break;
    case "untranscribed": Object.assign(where, { content: "", transcript: "", imageKey: { not: "" } }); break;
    case "agent_note": where.agentNote = { not: "" }; break;
  }
  if (f.status && f.status !== "agent_note" && !f.includeNoted) and.push({ NOT: { agentNote: { contains: MAINTENANCE_NOTE } } });
  if (and.length) where.AND = and;
  const take = Math.min(Math.max(1, f.limit ?? 10), WORK_LIMIT);
  const [total, rows] = await Promise.all([
    prisma.questionItem.count({ where }),
    prisma.questionItem.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { page: "asc" }, { id: "asc" }],
      skip: Math.max(0, f.offset ?? 0),
      take,
      select: {
        id: true, type: true, subject: true, grade: true, topic: true, difficulty: true, level: true, answer: true, answerBy: true,
        explanation: true, agentNote: true, needsReview: true, basis: true, content: true, transcript: true, imageKey: true,
        curriculumTopicId: true, sourceNote: true, page: true, source: { select: { name: true } },
      },
    }),
  ]);
  const outcomes = rows.some((r) => r.curriculumTopicId) ? new Map((await curriculumOutcomes(ownerId)).map((o) => [o.id, o])) : new Map();
  const items = [];
  for (const { content, transcript, imageKey, curriculumTopicId, source, ...r } of rows) {
    const written = parseContent(content);
    const text = written ?? parseContent(transcript);
    const cut = !written && !!imageKey;
    const o = curriculumTopicId ? outcomes.get(curriculumTopicId) : undefined;
    const file = cut && (!text || f.images || f.status === "untranscribed") ? await getFile(ownerId, imageKey).catch(() => null) : null;
    items.push({
      ...r,
      status: r.needsReview ? "pending review" : "approved",
      cut,
      stem: text?.stem ?? null,
      options: text?.options,
      outcome: o ? { code: o.code, text: o.outcome } : null,
      source: source?.name ?? "",
      image: file ? { data: Buffer.from(file.data).toString("base64"), mimeType: file.type } : null,
    });
  }
  return { total, items };
}

/** Agent'ın bir soruda doldurmak istediği alanlar. */
export type AgentEdit = {
  id: string;
  answer?: string | string[];
  explanation?: string;
  topic?: string;
  level?: string;
  /** Yalnızca kesilmiş sorular: görseldeki kök ve şıklar */
  text?: { stem: string; options?: string[] };
  /** Agent notuna eklenir (şüphe, çözülemeyen nokta, dolu alan için öneri) */
  note?: string;
};

/**
 * Agent'ın düzenlemelerini yazar. Önce hepsi doğrulanır (bir hata varsa hiçbiri yazılmaz; hata "3. soru: …" diye başlar),
 * sonra yalnızca boş alanlar doldurulur. Soru başına doldurulan ve dolu olduğu için dokunulmayan alanları döndürür.
 */
export async function agentUpdate(ownerId: string, list: AgentEdit[]) {
  if (!Array.isArray(list) || !list.length) throw invalid("Düzenleme yok.");
  if (list.length > LIMITS.batch) throw invalid(`Tek seferde en fazla ${LIMITS.batch} soru.`);
  const rows = await prisma.questionItem.findMany({
    where: { ownerId, id: { in: list.map((x) => String(x.id)) }, archivedAt: null, withdrawnByAuthorAt: null },
    select: {
      id: true, type: true, content: true, transcript: true, imageKey: true, answer: true, explanation: true, topic: true, level: true,
      subject: true, grade: true, text: true, sourceNote: true, agentNote: true,
    },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const many = list.length > 1;

  const plans = list.map((x, i) => {
    const at = many ? `${i + 1}. soru: ` : "";
    const r = byId.get(String(x.id));
    if (!r) throw notFound(`${at}soru bulunamadı ya da arşivde (${x.id}).`);
    const type = isQuestionType(r.type) ? r.type : "MC";
    const written = parseContent(r.content);
    const shown = written ?? parseContent(r.transcript);
    const data: Prisma.QuestionItemUpdateInput = {};
    const filled: string[] = [];
    const kept: string[] = [];
    let topic: string | null = null;
    let transcript: QuestionContent | null = null;

    if (x.answer !== undefined && String(x.answer).trim()) {
      if (r.answer) kept.push("answer");
      else {
        const answer = normalizeAnswer(type, x.answer, shown?.options?.length);
        if (!answer) throw invalid(`${at}cevap sorunun türüne uymuyor (${type === "MC" ? "şık harfi, ör. B" : type === "TF" ? "D ya da Y" : "metin"}).`);
        if (type === "FILL" && written && splitFill(answer).length !== countBlanks(written.stem)) throw invalid(`${at}her boşluk için bir cevap verin.`);
        data.answer = answer.slice(0, TEXT_LIMITS.answer);
        data.answerBy = "agent";
        filled.push("answer");
      }
    }
    if (x.explanation !== undefined && x.explanation.trim()) {
      if (r.explanation) kept.push("explanation");
      else {
        data.explanation = cleanExplanation(x.explanation);
        filled.push("explanation");
      }
    }
    if (x.topic !== undefined && x.topic.trim()) {
      if (r.topic) kept.push("topic");
      else {
        topic = x.topic.trim().slice(0, 120);
        filled.push("topic");
      }
    }
    if (x.level !== undefined && x.level.trim()) {
      const level = normalizeLevel(x.level);
      if (!level) throw invalid(`${at}bilişsel düzey geçersiz (${x.level}).`);
      if (r.level) kept.push("level");
      else {
        data.level = level;
        filled.push("level");
      }
    }
    if (x.text) {
      if (written || !r.imageKey) throw invalid(`${at}bu soru yazılı; metin yalnızca kesilmiş (görsel) sorulara yazılır.`);
      if (r.transcript) kept.push("text");
      else {
        const stem = String(x.text.stem ?? "").replace(/\r\n?/g, "\n").trim().slice(0, TEXT_LIMITS.stem);
        if (!stem) throw invalid(`${at}metin boş.`);
        let options = (x.text.options ?? []).map((o) => String(o ?? "").trim().slice(0, TEXT_LIMITS.option)).filter(Boolean).slice(0, MAX_OPTIONS);
        // "A) …" önekleri (kitapçık harfi kendisi ekler): hepsi harfliyse atılır
        if (options.length && options.every((o, j) => new RegExp(`^${OPTION_LETTERS[j]}\\s*[).:-]\\s*`, "i").test(o))) options = options.map((o) => o.replace(/^[A-Ea-e]\s*[).:-]\s*/, ""));
        transcript = options.length ? { stem, options } : { stem };
        filled.push("text");
      }
    }
    if (x.note?.trim()) {
      data.agentNote = [r.agentNote, `${MAINTENANCE_NOTE} ${x.note.trim().replace(/\s*\n\s*/g, " ")}`].filter(Boolean).join("\n").slice(-TEXT_LIMITS.agentNote);
    }
    // Cevap, çözüm, konu ya da düzey değiştiyse öğretmen yeniden bakar; yalnızca metin ya da not yazıldıysa onay durumu değişmez
    if (filled.some((k) => k !== "text")) data.needsReview = true;
    return { r, data, filled, kept, topic, transcript, noted: !!x.note?.trim() };
  });

  const canon = plans.some((p) => p.topic || p.transcript) ? await canonizer(ownerId) : null;
  const writes = plans.map((p) => {
    const data = { ...p.data };
    let tags = { subject: p.r.subject, topic: p.r.topic };
    if (p.topic && canon) {
      const c = canon({ subject: p.r.subject, grade: p.r.grade, topic: p.topic });
      Object.assign(data, { topic: c.topic, curriculumTopicId: c.curriculumTopicId });
      tags = { subject: c.subject, topic: c.topic };
    }
    let text = p.r.text;
    if (p.transcript) {
      text = plainText(p.transcript);
      Object.assign(data, { transcript: JSON.stringify(p.transcript), transcriptBy: "AI", text });
    }
    if (p.topic || p.transcript) data.searchText = searchOf(tags, text, p.r.sourceNote);
    return { id: p.r.id, data };
  });
  await canon?.flush();
  await prisma.$transaction(writes.filter((w) => Object.keys(w.data).length).map((w) => prisma.questionItem.update({ where: { id: w.id }, data: w.data })));

  return {
    updated: plans.filter((p) => p.filled.length || p.noted).length,
    sentToReview: plans.filter((p) => p.data.needsReview).length,
    results: plans.map((p) => ({ id: p.r.id, filled: p.filled, ...(p.kept.length ? { kept: p.kept } : {}), ...(p.noted ? { noted: true } : {}) })),
  };
}
