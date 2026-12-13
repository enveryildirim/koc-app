type Choice = { id: string; seen: boolean; uses: number };

/** Önce farklı kazanımlara birer soru ver, ardından kalan sayı kadar uygun soru ekle. */
export function choosePracticeQuestions(groups: Choice[][], limit = 5) {
  const lists = groups.map((rows) => [...rows].sort((a, b) => Number(a.seen) - Number(b.seen) || a.uses - b.uses));
  const ids = new Set<string>();
  for (let index = 0; index < limit; index++) {
    let added = false;
    for (const rows of lists) {
      const next = rows.find((row) => !ids.has(row.id));
      if (!next) continue;
      ids.add(next.id);
      added = true;
      if (ids.size === limit) return [...ids];
    }
    if (!added) break;
  }
  return [...ids];
}
