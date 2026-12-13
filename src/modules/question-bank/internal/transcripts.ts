import { prisma } from "@/shared/db";
import { invalid, notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { LIMITS, plainText } from "../index";
import { cleanTranscript, searchOf, TranscriptContentInput } from "./item-fields";

/** Yazıya geçirilen metin: kök + şıklar (çoktan seçmelide). Formüller düz metin (√, ², π). */
const TranscriptInput = TranscriptContentInput.extend({ id: field.id("Soru seçin.") });
const TranscriptsInput = z
  .array(TranscriptInput, "Metin yok.")
  .min(1, "Metin yok.")
  .max(LIMITS.batch, `Tek seferde en fazla ${LIMITS.batch} soru.`);

/**
 * Kesilmiş (yalnızca görsel) sorulara metin yazar. Kitapçıkta soru yine görsel basılır; metin arama ve benzerlik içindir,
 * bu yüzden soru yeniden onaya düşmez (karttaki işaretten kimin çıkardığı görünür).
 * by = "AI": öğretmenin elle yazdığı metnin üzerine yazmaz (`skipped`); "MANUAL": her zaman yazar. Boş kök metni siler.
 */
export async function setTranscripts(ownerId: string, input: unknown, by: "AI" | "MANUAL") {
  const list = parse(TranscriptsInput, input);
  const rows = await prisma.questionItem.findMany({
    where: { ownerId, id: { in: list.map((x) => x.id) } },
    select: { id: true, content: true, subject: true, topic: true, sourceNote: true, transcriptBy: true },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const many = list.length > 1;
  const updates = list.map((x, i) => {
    const at = many ? `${i + 1}. soru: ` : "";
    const r = byId.get(x.id);
    if (!r) throw notFound(`${at}soru bulunamadı (${x.id}).`);
    if (r.content) throw invalid(`${at}bu soru zaten yazılı; metin yalnızca kesilmiş (görsel) sorulara yazılır.`);
    return { r, content: cleanTranscript(x) };
  });
  let updated = 0;
  const skipped: string[] = [];
  for (const u of updates) {
    if (by === "AI" && u.r.transcriptBy === "MANUAL") {
      skipped.push(u.r.id);
      continue;
    }
    const text = u.content ? plainText(u.content) : "";
    await prisma.questionItem.update({
      where: { id: u.r.id },
      data: { transcript: u.content ? JSON.stringify(u.content) : "", transcriptBy: u.content ? by : "", text, searchText: searchOf(u.r, text, u.r.sourceNote) },
    });
    updated++;
  }
  return { updated, skipped };
}
