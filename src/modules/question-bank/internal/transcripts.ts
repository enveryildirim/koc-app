import { prisma } from "@/shared/db";
import { invalid, notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { LIMITS, MAX_OPTIONS, plainText, TEXT_LIMITS, type QuestionContent } from "../index";
import { searchOf, str } from "./item-fields";

/** Yazıya geçirilen metin: kök + şıklar (çoktan seçmelide). Formüller düz metin (√, ², π). */
const TranscriptInput = z.object({
  id: field.id("Soru seçin."),
  stem: z.string("Soru metni geçersiz.").nullish(),
  options: z.array(z.string("Şıklar geçersiz."), "Şıklar geçersiz.").nullish(),
});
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
    const stem = (x.stem ?? "").replace(/\r\n?/g, "\n").trim().slice(0, TEXT_LIMITS.stem);
    const options = (x.options ?? []).map((o) => str(o, TEXT_LIMITS.option)).filter(Boolean).slice(0, MAX_OPTIONS);
    const content: QuestionContent = options.length ? { stem, options } : { stem };
    return { r, content, empty: !stem };
  });
  let updated = 0;
  const skipped: string[] = [];
  for (const u of updates) {
    if (by === "AI" && u.r.transcriptBy === "MANUAL") {
      skipped.push(u.r.id);
      continue;
    }
    const text = u.empty ? "" : plainText(u.content);
    await prisma.questionItem.update({
      where: { id: u.r.id },
      data: { transcript: u.empty ? "" : JSON.stringify(u.content), transcriptBy: u.empty ? "" : by, text, searchText: searchOf(u.r, text, u.r.sourceNote) },
    });
    updated++;
  }
  return { updated, skipped };
}
