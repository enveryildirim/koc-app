/**
 * Okutma listesinin sınıfa göre durumu (saf): kimin formu okundu, kiminki eksik.
 * Numaralar `normNo` biçimindedir (baştaki sıfırsız), okutma ekranının öğrenci eşlemesiyle aynı.
 */
export type ScanClass = { id: string; name: string; students: { no: string; name: string }[] };
export type ClassProgress = { id: string; name: string; total: number; missing: ScanClass["students"] };

/**
 * Hangi sınıfların eksiği gösterilsin? Öğretmenin seçimi (`choice`) önceliklidir; seçmediği sınıf, formları okutuldukça
 * kendiliğinden gelir. Başka sınıfa yanlış eşleşen tek form o sınıfı getirmesin diye en az iki form ya da en çok okutulan
 * sınıf olması aranır.
 */
export function chosenClasses(classes: ScanClass[], scanned: ReadonlySet<string>, choice: Readonly<Record<string, boolean>>) {
  const counts = classes.map((c) => c.students.filter(({ no }) => scanned.has(no)).length);
  const most = Math.max(...counts);
  return classes.filter((c, i) => choice[c.id] ?? (classes.length === 1 || counts[i] >= 2 || (counts[i] > 0 && counts[i] === most)));
}

export function classProgress(classes: ScanClass[], scanned: ReadonlySet<string>): ClassProgress[] {
  return classes.map(({ id, name, students }) => ({ id, name, total: students.length, missing: students.filter(({ no }) => !scanned.has(no)) }));
}

/** "23 / 30 okutuldu · 7 eksik" */
export function progressText(progress: ClassProgress[]) {
  const total = progress.reduce((sum, c) => sum + c.total, 0);
  const missing = progress.reduce((sum, c) => sum + c.missing.length, 0);
  return `${total - missing} / ${total} okutuldu${missing ? ` · ${missing} eksik` : ""}`;
}
