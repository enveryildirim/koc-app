import { parseSections, topicStatKey, topicStats, type TopicStat } from "./domain";

/** Bir öğrencinin denemelerdeki başarısını bölüm ve kazanım (eski kayıtlarda konu adı) bazında birleştirir. */
export function combinedTopics(results: { answers: string; booklet: string; exam: { sections: string; date?: Date } }[]): (TopicStat & { latestDate?: Date })[] {
  const map = new Map<string, TopicStat & { latestDate?: Date }>();
  for (const r of results) {
    for (const t of topicStats(parseSections(r.exam.sections), [r], { byOutcome: true })) {
      if (t.total === 0) continue;
      const k = topicStatKey(t);
      const cur = map.get(k) ?? { ...t, questions: 0, correct: 0, total: 0 };
      if (!cur.topic && t.topic) cur.topic = t.topic;
      cur.questions += t.questions;
      cur.correct += t.correct;
      cur.total += t.total;
      if (r.exam.date && (!cur.latestDate || r.exam.date > cur.latestDate)) cur.latestDate = r.exam.date;
      map.set(k, cur);
    }
  }
  return [...map.values()].map((x) => ({ ...x, rate: x.total ? Math.round((x.correct / x.total) * 100) : 0 }));
}
