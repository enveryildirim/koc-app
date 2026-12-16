import { TOPICS_GUNLUK } from "./topics-gunluk";
import { TOPICS_TAKIP } from "./topics-takip";
import { TOPICS_YONETIM } from "./topics-yonetim";
import type { HelpTopic, HelpVideo } from "./types";

export type { HelpTask, HelpTopic, HelpVideo } from "./types";
export { HELP_VIDEOS, TYPE_HELP_VIDEOS } from "./videos";

/** Konunun videoları (tek ya da birkaç). */
export const videosOf = (topic: HelpTopic): HelpVideo[] => (topic.video ? [topic.video].flat() : []);

/** Bütün sayfa yardımları: kurum paneli ve öğretmen ekranları. */
export const HELP_TOPICS: HelpTopic[] = [...TOPICS_GUNLUK, ...TOPICS_TAKIP, ...TOPICS_YONETIM];

const parts = (path: string) => path.split("/").filter(Boolean);

/** Kalıp adrese uyuyorsa sabit parça sayısı (öncelik için), uymuyorsa -1. "[id]" tek parçaya uyar. */
export function matchScore(pattern: string, path: string): number {
  const p = parts(pattern);
  const a = parts(path);
  if (p.length !== a.length) return -1;
  let fixed = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith("[") && p[i].endsWith("]")) continue;
    if (p[i] !== decodeURIComponent(a[i])) return -1;
    fixed++;
  }
  return fixed;
}

/** Adresin yardım konusu: en çok sabit parçası uyan konu; yoksa null (yardım düğmesi görünmez). */
export function helpFor(pathname: string, topics: HelpTopic[] = HELP_TOPICS): HelpTopic | null {
  let best: HelpTopic | null = null;
  let bestScore = -1;
  for (const t of topics) {
    for (const pattern of t.paths) {
      const s = matchScore(pattern, pathname);
      if (s > bestScore) {
        best = t;
        bestScore = s;
      }
    }
  }
  return best;
}
