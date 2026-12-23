/** Ödev durum etiketleri (istemci + sunucu güvenli). */

export const STATUS: Record<string, { label: string; cls: string; on: string }> = {
  DONE: { label: "Yaptı", cls: "bg-emerald-50 text-emerald-700", on: "bg-emerald-600 text-surface ring-emerald-600" },
  PARTIAL: { label: "Eksik", cls: "bg-amber-50 text-amber-700", on: "bg-amber-500 text-surface ring-amber-500" },
  NOT_DONE: { label: "Yapmadı", cls: "bg-red-50 text-red-700", on: "bg-red-600 text-surface ring-red-600" },
  PENDING: { label: "Bekliyor", cls: "bg-mist text-lead", on: "bg-slate-600 text-surface ring-slate-600" },
};
export const STATUS_ORDER = ["DONE", "PARTIAL", "NOT_DONE", "PENDING"] as const;

/** Rozet için kısa biçim (STATUS ile aynı kaynak). */
export const HOMEWORK: Record<string, { label: string; cls: string }> = STATUS;

/** Öğrenci durumlarının dağılımı; `total` tüm kayıtlar. */
export type StatusCounts = { DONE: number; PARTIAL: number; NOT_DONE: number; PENDING: number; total: number };

export const emptyCounts = (): StatusCounts => ({ DONE: 0, PARTIAL: 0, NOT_DONE: 0, PENDING: 0, total: 0 });

/** Bir durumu sayaca ekler. */
export function tally(c: StatusCounts, status: string) {
  c.total++;
  if (status === "DONE" || status === "PARTIAL" || status === "NOT_DONE" || status === "PENDING") c[status]++;
  return c;
}

export const countStatuses = (statuses: { status: string }[]) => statuses.reduce((c, s) => tally(c, s.status), emptyCounts());

/** Yapma oranı (%) = Yaptı / (Yaptı + Eksik + Yapmadı); "Bekliyor" orana katılmaz. Değerlendirme yoksa null. */
export function doneRate(c: Pick<StatusCounts, "DONE" | "PARTIAL" | "NOT_DONE">) {
  const evaluated = c.DONE + c.PARTIAL + c.NOT_DONE;
  return evaluated ? Math.round((c.DONE / evaluated) * 100) : null;
}

/**
 * Ödev türleri. Ezber parçasında hoca dinler; durumlar verdi / eksik / veremedi diye okunur (kurum türleri planı, 4b).
 * Performans görevi okulun verdiği görev ya da projedir; durumlar teslim etti / eksik / teslim etmedi (4c).
 */
export const HOMEWORK_KINDS = ["HOMEWORK", "MEMORIZATION", "PERFORMANCE_TASK"] as const;
export type HomeworkKind = (typeof HOMEWORK_KINDS)[number];
export const HOMEWORK_KIND_LABELS: Record<HomeworkKind, string> = { HOMEWORK: "Ödev", MEMORIZATION: "Ezber", PERFORMANCE_TASK: "Performans görevi" };

export const PERFORMANCE_STATUS: Record<string, { label: string; cls: string; on: string }> = {
  DONE: { ...STATUS.DONE, label: "Teslim etti" },
  PARTIAL: { ...STATUS.PARTIAL, label: "Eksik" },
  NOT_DONE: { ...STATUS.NOT_DONE, label: "Teslim etmedi" },
  PENDING: { ...STATUS.PENDING, label: "Bekliyor" },
};

export const MEMORIZATION_STATUS: Record<string, { label: string; cls: string; on: string }> = {
  DONE: { ...STATUS.DONE, label: "Verdi" },
  PARTIAL: { ...STATUS.PARTIAL, label: "Eksik" },
  NOT_DONE: { ...STATUS.NOT_DONE, label: "Veremedi" },
  PENDING: { ...STATUS.PENDING, label: "Dinlenmedi" },
};

/**
 * Ödevin kime verildiği: bütün sınıfa verildiyse sınıf adı; öğrenciye özelse "9-A · Ad Soyad", birden fazlaysa "9-A · 3 öğrenci".
 */
export const assigneeLabel = (classroom: string, individual: boolean, students: { firstName: string; lastName: string }[]) =>
  !individual ? classroom : `${classroom} · ${students.length === 1 ? `${students[0].firstName} ${students[0].lastName}` : `${students.length} öğrenci`}`;

/** Ödev başına en çok madde: formda / devam ettirirken bir seferde eklenebilen ve ödevde toplam. */
export const ITEMS_PER_ENTRY = 20;
export const ITEMS_MAX = 50;

/** Her satırı bir madde olan metni maddelere ayırır (boş satırlar ve satır başındaki tire / nokta atılır). */
export const itemLines = (text: string) => text.split("\n").map((l) => l.replace(/^\s*[-•*]\s+/, "").trim()).filter(Boolean);

type Round = { seriesId: string | null; round: number; statuses: { studentId: string }[] };

/**
 * Listede işin yalnızca güncel kontrolleri: öğrencilerinden biri sonraki bir kontrole geçmiş ödev gizlenir. Aynı iş farklı
 * öğrencilere farklı tarihle devam ediyorsa her tarih ayrı satır kalır.
 */
export function currentRounds<T extends Round>(list: T[]): T[] {
  const last = new Map<string, number>();
  for (const h of list) if (h.seriesId) for (const s of h.statuses) {
    const key = `${h.seriesId}/${s.studentId}`;
    last.set(key, Math.max(last.get(key) ?? 0, h.round));
  }
  return list.filter((h) => !h.seriesId || h.statuses.every((s) => (last.get(`${h.seriesId}/${s.studentId}`) ?? 0) <= h.round));
}

/** Türün durum etiketleri (ödev, ezber ya da performans görevi). */
export const statusesFor = (kind: string | null | undefined) =>
  (kind === "MEMORIZATION" ? MEMORIZATION_STATUS : kind === "PERFORMANCE_TASK" ? PERFORMANCE_STATUS : STATUS);

/**
 * Geciken ezber: teslim günü geçmiş ve verilmemiş (eksik ya da veremedi) parça. Geç verilen parça "verdi" olur ve artık
 * gecikmiş sayılmaz. `today`: YYYY-MM-DD; teslim günü bugünden önceyse geçmiştir.
 */
export const isMemorizationDebt = (status: string, dueDay: string, today: string) => dueDay < today && (status === "PARTIAL" || status === "NOT_DONE");
