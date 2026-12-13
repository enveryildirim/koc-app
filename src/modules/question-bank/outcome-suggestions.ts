import { levelKey, subjectKey, foldName } from "@/modules/catalog";
import type { OutcomeRow } from "@/modules/curriculum";
import type { QuestionContent } from "./written";

const GENERIC = new Set([
  "aciklar", "aittir", "asagida", "asagidaki", "benzer", "bilgi", "bilgiler", "bir", "bunlardan", "cevap", "dogru",
  "durum", "eder", "gibi", "gore", "gosterir", "hangi", "hangisi", "hesaplar", "ifade", "ifadeler", "ilgili", "ise",
  "kac", "kactir", "kullanir", "nelerdir", "neden", "nasil", "olur", "ornek", "sekilde", "soru", "sonuc", "verilen",
  "veya", "yanlis", "yapar", "yaziniz", "yontem", "yukari", "yukarida", "yukaridaki",
]);
const phrase = (text: string) => ` ${foldName(text)} `;

// Yaygın çekim eklerini ayır. "Oranını" ve "oranı" eşleşir, "orantı" farklı kalır.
const ENDING = /(?:lar|ler)?(?:larini|lerini|sini|sunu|sinin|sunun|sina|sine|sinda|sinde|sindan|sinden|si|su|yi|yu|ya|ye|ini|unu|inin|unun|ina|ine|inda|inde|indan|inden|in|un|i|u|a|e|da|de|dan|den|la|le|daki|deki|lar|ler)$/u;

function words(text: string) {
  const terms = new Set<string>();
  for (const word of foldName(text).match(/\p{L}{3,}/gu) ?? []) {
    const root = word.replace(ENDING, "");
    const term = root.length >= 4 ? root : word;
    if (!GENERIC.has(word) && !GENERIC.has(term)) terms.add(term);
  }
  return terms;
}

/** Yanlış sınıftan öneri gelmemesi için ders ve düzeyin ikisi de gerekir. */
export function cropOutcomeScope(rows: readonly OutcomeRow[], subject: string, grade: string) {
  const subjectId = subjectKey(subject);
  const gradeId = levelKey(grade);
  if (!subjectId || !gradeId) return [];
  return rows.filter((row) => subjectKey(row.subject) === subjectId && levelKey(row.grade) === gradeId);
}

/** Konu adını ve kazanım açıklamasını kökle eşleştir. Şıklar yalnızca kökten desteklenen adayları sıralar. */
export function suggestCropOutcomes(content: QuestionContent, candidates: readonly OutcomeRow[]) {
  const stem = words(content.stem);
  if (!stem.size) return [];
  const stemPhrase = phrase(content.stem);
  const options = words((content.options ?? []).join(" "));
  const ranked = candidates.flatMap((row) => {
    const title = words(row.topic);
    const description = words(row.outcome);
    const titleHits = [...title].filter((word) => stem.has(word));
    const descriptionHits = [...description].filter((word) => !title.has(word) && stem.has(word));
    const fullTitle = title.size > 0 && stemPhrase.includes(phrase(row.topic));
    const strongTitle = titleHits.length >= 2 || (title.size === 1 && titleHits.some((word) => word.length >= 4));
    if (!fullTitle && !strongTitle && descriptionHits.length < 2 && !(titleHits.length && descriptionHits.length)) return [];
    const optionHits = new Set([...title, ...description].filter((word) => options.has(word))).size;
    const score = Number(fullTitle) * 4 + titleHits.length * 3 / Math.max(1, title.size) + Math.min(4, descriptionHits.length);
    return [{ row, score, optionHits }];
  });
  return ranked.sort((a, b) => b.score - a.score || b.optionHits - a.optionHits).slice(0, 3).map(({ row }) => row);
}
