import { prisma } from "@/shared/db";
import { invalid, needsConfirm, notFound } from "@/shared/errors";
import { removeFiles } from "@/shared/storage";
import { parse } from "@/shared/validation";
import { levelKey, subjectKey } from "@/modules/catalog";
import { needsAnswer, OPTION_LETTERS, parseContent, plainText, SIMILAR_KINDS, stripEmphasis, type Crop } from "../index";
import { similarForDrafts } from "./similar";
import { hashDistance, IMAGE_SAME, imageHash } from "./image-hash";
import { canonizer } from "./canonizer";
import { checkImages, storeImages } from "./item-images";
import { batchOf, cleanTranscript, cleanWritten, CutInput, searchOf, WrittenExtraInput } from "./item-fields";

/**
 * Kesme ekranından gelen soruları kaydeder: her etiket kaydı için bir PNG/JPG/WEBP görsel.
 * sourceId verilirse kurumun kaynağı olmalıdır.
 */
export async function createItems(ownerId: string, sourceId: string | null, metas: unknown, images: Uint8Array[], opts: { allowSimilar?: boolean } = {}) {
  const list = parse(batchOf("Soru bilgileri ile görseller eşleşmiyor."), metas);
  if (list.length !== images.length) throw invalid("Soru bilgileri ile görseller eşleşmiyor.");
  const many = list.length > 1;
  const parsed = list.map((m, i) => {
    try {
      return parse(CutInput, m);
    } catch (e) {
      throw many && e instanceof Error ? invalid(`${i + 1}. soru: ${e.message}`) : e;
    }
  });
  if (sourceId && !(await prisma.questionSource.findFirst({ where: { id: sourceId, ownerId }, select: { id: true } })))
    throw notFound("Kaynak bulunamadı.");

  checkImages(images);
  const canon = await canonizer(ownerId);
  const chosen = parsed.flatMap(({ curriculumTopicId }, index) => curriculumTopicId ? [{ id: curriculumTopicId, index }] : []);
  const missingOutcome = (index: number) => invalid(`${many ? `${index + 1}. soru için seçilen` : "Seçilen"} kazanım bu ders ve düzeyde bulunamadı. Sayfayı yenileyip kazanımı yeniden seçin.`);
  const rows = parsed.map(({ crop, page, sourceNote, answer, origin, transcript, ...tags }, i) => {
    const c = canon(tags);
    if (tags.curriculumTopicId && (!c.grade || c.curriculumTopicId !== tags.curriculumTopicId)) throw missingOutcome(i);
    const content = transcript && cleanTranscript(transcript);
    const text = content ? plainText(content) : "";
    return {
      ...tags,
      ...c,
      sourceNote,
      ...(content ? { transcript: JSON.stringify(content), transcriptBy: "MANUAL", text } : {}),
      searchText: searchOf(c, text, sourceNote),
      answer,
      origin,
      page: sourceId ? (page ?? null) : null,
      crop: sourceId && crop ? JSON.stringify(crop satisfies Crop) : "",
    };
  });

  // Görsel parmak izi: aynı görsel havuzda (ya da bu gönderimde) daha önce kesilmişse kayıt onay ister
  const hashes = await Promise.all(images.map(imageHash));
  if (!opts.allowSimilar) {
    const known = await prisma.questionItem.findMany({
      where: { ownerId, content: "", imageHash: { not: "" } },
      select: { imageHash: true, page: true, source: { select: { name: true } } },
    });
    const dup = hashes.flatMap((h, i) => {
      const k = known.find((x) => hashDistance(h, x.imageHash) <= IMAGE_SAME);
      const j = hashes.findIndex((x, n) => n < i && hashDistance(h, x) <= IMAGE_SAME);
      const who = many ? `${i + 1}. soru` : "Bu soru";
      if (k) return [`${who} havuzda zaten var${k.source ? ` (${k.source.name}${k.page ? `, s. ${k.page}` : ""})` : ""}.`];
      return j >= 0 ? [`${who}, ${j + 1}. soruyla aynı görsel.`] : [];
    });
    if (dup.length) throw needsConfirm([...dup.slice(0, 3), dup.length > 3 ? `ve ${dup.length - 3} soru daha.` : ""].filter(Boolean).join(" "));
  }
  await canon.flush();
  const keys = await storeImages(ownerId, images);
  try {
    const data = rows.map((r, i) => ({ ...r, ownerId, sourceId, imageKey: keys[i], imageHash: hashes[i] }));
    if (chosen.length) {
      await prisma.$transaction(async (tx) => {
        // Bir müfredat seti, önizleme ile görsellerin kaydı arasında değişmiş olabilir.
        const current = await tx.curriculumTopic.findMany({
          where: { ownerId, id: { in: [...new Set(chosen.map(({ id }) => id))] } },
          select: { id: true, subject: true, grade: true, topic: true },
        });
        const byId = new Map(current.map((row) => [row.id, row]));
        for (const { id, index } of chosen) {
          const row = rows[index];
          const outcome = byId.get(id);
          if (!outcome || subjectKey(outcome.subject) !== subjectKey(row.subject) || levelKey(outcome.grade) !== levelKey(row.grade)
            || outcome.topic !== row.topic) throw missingOutcome(index);
        }
        await tx.questionItem.createMany({ data });
      });
    } else {
      await prisma.questionItem.createMany({ data });
    }
  } catch (e) {
    await removeFiles(ownerId, keys);
    throw e;
  }
  return { created: rows.length };
}

/**
 * Kaydı kimin yazdığı: AI (MCP üzerinden bir yapay zekâ agent'ı) ise soru onay bekler.
 * allowSimilar: elle yazmada havuzdaki bir soruyla "Aynı soru" çıkarsa kayıt onay ister (409 + confirm); kullanıcı onaylarsa true gelir.
 */
export type WrittenBy = { origin?: "MANUAL" | "AI"; allowSimilar?: boolean };

const short = (s: string, n = 70) => {
  const t = stripEmphasis(s).replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t || "(görselli soru)";
};

/**
 * Elle yazılan ya da yapıştırılıp bölünen soruları kaydeder. images[i]: i. sorunun isteğe bağlı görseli (yoksa null).
 * Hatalı bir soru varsa hiçbiri kaydedilmez; ileti sorunun sırasını söyler.
 * `by.origin = "AI"`: soru "onay bekliyor" olarak kaydedilir (öğretmen onaylayana kadar havuzda ve sınav kurarken görünmez).
 */
export async function createWrittenItems(ownerId: string, metas: unknown, images: (Uint8Array | null)[], by: WrittenBy = {}) {
  const ai = by.origin === "AI";
  const list = parse(batchOf("Kaydedilecek soru yok."), metas);
  checkImages(images);
  const canon = await canonizer(ownerId);
  const many = list.length > 1;
  const rows = list.map((input, i) => {
    const label = many ? `${i + 1}. soru` : "";
    try {
      const w = cleanWritten(input, !!images[i], label);
      const { explanation, sourceNote, agentNote: note, basis: givenBasis, answerBy: givenBy, ...tags } = parse(WrittenExtraInput, input);
      // Elle yazarken cevap sonradan girilebilir; yapay zekâdan gelen soruda eksik ya da geçersiz cevap hata sayılır (agent düzeltsin)
      if (ai && needsAnswer(w.type) && !w.answer)
        throw invalid(
          w.type === "MC" ? `Cevap eksik ya da geçersiz; şıklardan birinin harfi olmalı (A–${OPTION_LETTERS[(w.content.options?.length ?? 2) - 1]}).`
          : w.type === "TF" ? 'Cevap eksik ya da geçersiz; "D" (doğru) ya da "Y" (yanlış) olmalı.'
          : "Cevap eksik; her boşluk için bir cevap girin.",
        );
      const basis = ai ? (givenBasis ?? "original") : "";
      // Çözümü yazmak agent'ı soruyu gerçekten çözmeye zorlar; öğretmen de anahtarı çözümle karşılaştırır.
      // Kaynaktan olduğu gibi aktarılan soruda kaynakta çözüm olmayabilir: isteğe bağlı
      if (ai && basis !== "transcribed" && !explanation) throw invalid("Çözüm (explanation) eksik; her sorunun çözümünü yazın.");
      const c = canon(tags);
      const extra = { explanation, sourceNote };
      const agentNote = ai ? note : "";
      // Uyarlanan / yeni yazılan sorunun cevabını agent bulmuştur; aktarılanda kaynağın anahtarı mı, agent mı (bilinmiyorsa boş)
      const answerBy = !ai ? "" : basis !== "transcribed" ? "agent" : (givenBy ?? "");
      return { ...tags, ...c, ...extra, agentNote, basis, answerBy, searchText: searchOf(c, w.text, extra.sourceNote), type: w.type, content: JSON.stringify(w.content), text: w.text, answer: w.answer, origin: ai ? "AI" : "MANUAL", needsReview: ai };
    } catch (e) {
      if (label && e instanceof Error && !e.message.startsWith(label)) throw invalid(`${label}: ${e.message}`);
      throw e;
    }
  });
  // Tekrar kontrolü: elle yazmada "Aynı soru" kaydı durdurur (kullanıcı onaylarsa geçer); yapay zekâda kaydedilir, sonuçta bildirilir
  const sim = await similarForDrafts(ownerId, rows.map((r) => ({ subject: r.subject, content: parseContent(r.content) ?? { stem: "" }, type: r.type, answer: r.answer })));
  const nth = (i: number) => (many ? `${i + 1}. soru` : "Bu soru");
  if (!ai && !by.allowSimilar) {
    const same = sim.flatMap((x, i) => {
      const b = x.bank.find((h) => h.kind === "same");
      const d = x.drafts.find((h) => h.kind === "same" && h.index < i);
      const where = (h: { pending: boolean; archived: boolean }) => (h.archived ? " (arşivde)" : h.pending ? " (onay bekliyor)" : "");
      return b ? [`${nth(i)} havuzdaki “${short(b.stem)}”${where(b)} sorusuyla aynı görünüyor.`] : d ? [`${nth(i)}, ${d.index + 1}. soruyla aynı görünüyor.`] : [];
    });
    if (same.length) throw needsConfirm([...same.slice(0, 3), same.length > 3 ? `ve ${same.length - 3} soru daha.` : ""].filter(Boolean).join(" "));
  }
  await canon.flush();
  const keys = await storeImages(ownerId, rows.map((_, i) => images[i] ?? null));
  let ids: string[];
  try {
    ids = await prisma.$transaction(rows.map((r, i) => prisma.questionItem.create({ data: { ...r, ownerId, sourceId: null, imageKey: keys[i] }, select: { id: true } }))).then((x) => x.map((r) => r.id));
  } catch (e) {
    await removeFiles(ownerId, keys);
    throw e;
  }
  // Benzerler: havuzdakiler ve aynı gönderimdeki diğer sorular (kayıt sonrası kimlikleriyle)
  const similar = sim.flatMap((x, i) => {
    const list = [
      ...x.bank.map((h) => ({ id: h.id, kind: h.kind, stem: short(h.stem, 120), pending: h.pending, archived: h.archived })),
      ...x.drafts.map((d) => ({ id: ids[d.index], kind: d.kind, stem: short(rows[d.index].text, 120), pending: ai, archived: false })),
    ];
    return list.length ? [{ question: i + 1, id: ids[i], similar: list.map((h) => ({ ...h, label: SIMILAR_KINDS[h.kind].label })) }] : [];
  });
  return { created: rows.length, pendingReview: ai, ids, similar };
}
