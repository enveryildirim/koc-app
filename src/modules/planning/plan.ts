/** Yıllık ders planı: metinden haftalara dağıtım ve ilerleme hesabı (istemci + sunucu güvenli). */
import { addDays, dayOfWeek } from "@/shared/date";

export type PlanLine = { topic: string; weeks: number; sameWeek: boolean; unit: string };
export type PlanSlot = { order: number; topic: string; unit: string; week: string; endWeek: string };
export type Range = { start: string; end: string };

export const PLAN_HELP =
  "Her satıra bir konu yazın. Birden fazla hafta sürecekse sonuna | ve hafta sayısını ekleyin (Üslü Sayılar | 3). Önceki konuyla aynı haftada işlenecekse başına + koyun. # ile başlayan satır ünite başlığıdır (# Tecvid).";

/** Verilen günün haftasının Pazartesi'si. */
export const mondayOf = (date: string) => addDays(date, 1 - dayOfWeek(date));

/**
 * Metni satırlara ayrıştırır. Excel'den yapıştırmada sekme ayırıcısı da kabul edilir.
 * "# Ünite adı" satırı sonraki konuların ünitesini belirler ("#" tek başına üniteyi kapatır).
 */
export function parsePlan(source: string): { lines: PlanLine[]; errors: string[] } {
  const lines: PlanLine[] = [];
  const errors: string[] = [];
  let unit = "";
  source.split(/\r?\n/).forEach((raw, i) => {
    let text = raw.trim();
    if (!text) return;
    if (text.startsWith("#")) {
      unit = text.replace(/^#+/, "").trim().slice(0, 120);
      return;
    }
    const sameWeek = text.startsWith("+");
    if (sameWeek) text = text.slice(1).trim();
    // Ayırıcıdan önceki boşluk yalnız dizinin başından aranır (uzun boşlukta karesel zaman almasın)
    const [topicPart, weeksPart] = text.split(/(?:(?<!\s)\s+)?[|\t]\s*/);
    const topic = (topicPart ?? "").trim();
    let weeks = 1;
    if (weeksPart !== undefined && weeksPart.trim() !== "") {
      weeks = Number(weeksPart.trim().replace(",", "."));
      if (!Number.isInteger(weeks) || weeks < 1 || weeks > 20) {
        errors.push(`${i + 1}. satır: hafta sayısı 1–20 arası tam sayı olmalı.`);
        return;
      }
    }
    if (!topic) {
      errors.push(`${i + 1}. satır: konu adı boş.`);
      return;
    }
    if (sameWeek && !lines.some((l) => l.unit === unit)) {
      errors.push(`${i + 1}. satır: ${unit ? "ünitenin" : "planın"} ilk konusu "+" ile başlayamaz.`);
      return;
    }
    lines.push({ topic: topic.slice(0, 200), weeks: sameWeek ? 0 : weeks, sameWeek, unit });
  });
  return { lines, errors };
}

/**
 * `parsePlan`'in tersi: satırlardan plan metni. Ünite değişince "# Ünite" yazılır; ünitesiz satıra geçerken tek başına "#".
 * `formatPlan(parsePlan(m).lines)` aynı planı verir (hafta çizelgesi metni bu yolla üretir, kayıt biçimi değişmez).
 */
export function formatPlan(lines: PlanLine[]): string {
  const out: string[] = [];
  let unit = "";
  lines.forEach((l) => {
    if (l.unit !== unit) out.push(l.unit ? `# ${l.unit}` : "#");
    unit = l.unit;
    out.push(l.sameWeek ? `+ ${l.topic}` : l.weeks > 1 ? `${l.topic} | ${l.weeks}` : l.topic);
  });
  return out.join("\n");
}

/**
 * "+" (önceki konuyla aynı hafta) planın ya da ünitenin ilk konusunda olamaz (`parsePlan` reddeder). Sıra değişince
 * böyle kalan satır kendi haftasına alınır.
 */
export function fixSameWeek(lines: PlanLine[]): PlanLine[] {
  return lines.map((l, i) => (l.sameWeek && !lines.slice(0, i).some((p) => p.unit === l.unit) ? { ...l, sameWeek: false, weeks: 1 } : l));
}

/** Hafta çizelgesindeki düzenlemeler. */
export type PlanEdit =
  | { kind: "weeks"; index: number; delta: number }
  | { kind: "move"; index: number; delta: -1 | 1 }
  | { kind: "sameWeek"; index: number }
  | { kind: "remove"; index: number }
  | { kind: "add"; line: { topic: string; unit: string; weeks: number }; at?: number };

/** Düzenlemeyi uygular; süre 1–20 hafta arasında kalır, geçersiz "+" satırları düzeltilir. */
export function editPlan(lines: PlanLine[], e: PlanEdit): PlanLine[] {
  const next = [...lines];
  if (e.kind === "add") {
    const line = { topic: e.line.topic.trim().slice(0, 200), unit: e.line.unit, weeks: Math.min(20, Math.max(1, e.line.weeks)), sameWeek: false };
    if (!line.topic) return lines;
    next.splice(e.at === undefined ? next.length : Math.max(0, Math.min(next.length, e.at)), 0, line);
    return fixSameWeek(next);
  }
  const l = next[e.index];
  if (!l) return lines;
  if (e.kind === "weeks") {
    if (l.sameWeek) return lines;
    next[e.index] = { ...l, weeks: Math.min(20, Math.max(1, l.weeks + e.delta)) };
  } else if (e.kind === "move") {
    const j = e.index + e.delta;
    if (j < 0 || j >= next.length) return lines;
    [next[e.index], next[j]] = [next[j], next[e.index]];
  } else if (e.kind === "sameWeek") {
    next[e.index] = l.sameWeek ? { ...l, sameWeek: false, weeks: 1 } : { ...l, sameWeek: true, weeks: 0 };
  } else {
    next.splice(e.index, 1);
  }
  return fixSameWeek(next);
}

/** Hafta çizelgesinin satırı: tatil haftası ya da konu (dağıtıldığı haftalar ve ders haftası numaraları, 1 = ilk ders haftası). */
export type PlanRow =
  | { kind: "holiday"; week: string }
  | { kind: "topic"; index: number; line: PlanLine; week: string; endWeek: string; from: number; to: number };

/**
 * Konuları haftalara dağıtır (`layoutPlan`) ve çizelge satırlarını verir: konular sırayla, tatil haftaları tarih
 * sırasında ayrı satır (birkaç haftalık konunun içine düşen tatil o konudan sonra). Ders haftası numarası tatilleri saymaz (kurumun "Ders haftası: 2/45" sayacı gibi).
 */
export function planRows(lines: PlanLine[], startDate: string, holidays: Range[]): PlanRow[] {
  const slots = layoutPlan(lines, startDate, holidays);
  if (!slots.length) return [];
  const first = mondayOf(startDate);
  const last = slots.reduce((a, s) => (s.endWeek > a ? s.endWeek : a), slots[0].endWeek);
  const num = new Map<string, number>();
  let n = 0;
  for (let w = first; w <= last; w = addDays(w, 7)) if (!isHolidayWeek(w, holidays)) num.set(w, ++n);
  const rows: PlanRow[] = [];
  let i = 0;
  // Konu takibindeki gibi tarih sırası: birkaç haftalık konunun içine düşen tatil, o konunun satırından sonra gelir
  for (let w = first; w <= last; w = addDays(w, 7)) {
    if (!num.has(w)) rows.push({ kind: "holiday", week: w });
    for (; i < slots.length && slots[i].week <= w; i++) {
      const s = slots[i];
      rows.push({ kind: "topic", index: i, line: lines[i], week: s.week, endWeek: s.endWeek, from: num.get(s.week) ?? 0, to: num.get(s.endWeek) ?? 0 });
    }
  }
  return rows;
}

/** Hafta içinin (Pzt–Cum) tamamı tatilse o hafta ders haftası sayılmaz. */
export function isHolidayWeek(monday: string, holidays: Range[]) {
  for (let i = 0; i < 5; i++) {
    const d = addDays(monday, i);
    if (!holidays.some((h) => h.start <= d && d <= h.end)) return false;
  }
  return true;
}

/**
 * Konuları başlangıç haftasından itibaren sırayla ders haftalarına yerleştirir; tatil haftaları atlanır.
 * `+` ile başlayan konu önceki konunun haftalarını paylaşır. Üniteler art arda işlenir.
 */
export function layoutPlan(lines: PlanLine[], startDate: string, holidays: Range[]): PlanSlot[] {
  const slots: PlanSlot[] = [];
  let next = mondayOf(startDate);
  const teachingWeek = (from: string) => {
    let w = from;
    for (let guard = 0; guard < 60 && isHolidayWeek(w, holidays); guard++) w = addDays(w, 7);
    return w;
  };
  lines.forEach((l, order) => {
    const prev = slots[slots.length - 1];
    if (l.sameWeek && prev) {
      slots.push({ order, topic: l.topic, unit: l.unit, week: prev.week, endWeek: prev.endWeek });
      return;
    }
    const week = teachingWeek(next);
    let end = week;
    for (let k = 1; k < l.weeks; k++) end = teachingWeek(addDays(end, 7));
    slots.push({ order, topic: l.topic, unit: l.unit, week, endWeek: end });
    next = addDays(end, 7);
  });
  return slots;
}

/** Plan satırları hafta sırasıyla. */
export const byWeek = <T extends { week: string; order: number }>(items: T[]) =>
  [...items].sort((a, b) => a.week.localeCompare(b.week) || a.order - b.order);

/** Konunun durumu bugüne göre. */
export function itemState(item: { week: string; endWeek: string; doneDate: string | null }, today: string) {
  if (item.doneDate) return "done" as const;
  const thisWeek = mondayOf(today);
  if (item.endWeek < thisWeek) return "late" as const;
  if (item.week <= thisWeek) return "current" as const;
  return "upcoming" as const;
}

/**
 * Planın ilerleme özeti. `behindWeeks`: işlenmemiş en eski konunun bitiş haftasından bu yana geçen
 * hafta sayısı (0 = plana uygun).
 */
export function planProgress(items: { week: string; endWeek: string; doneDate: string | null }[], today: string) {
  const thisWeek = mondayOf(today);
  const total = items.length;
  const done = items.filter((i) => i.doneDate).length;
  const due = items.filter((i) => i.endWeek < thisWeek).length;
  const late = items.filter((i) => !i.doneDate && i.endWeek < thisWeek);
  const oldest = late.reduce<string | null>((a, i) => (a === null || i.endWeek < a ? i.endWeek : a), null);
  const behindWeeks = oldest ? Math.round((Date.parse(thisWeek) - Date.parse(oldest)) / (7 * 86400000)) : 0;
  return { total, done, due, late: late.length, behindWeeks, rate: total ? Math.round((done / total) * 100) : 0 };
}

/** Eğitim yılı için önerilen başlangıç: 8 Eylül ve sonrasındaki ilk Pazartesi. */
export function defaultPlanStart(year: number) {
  const d = `${year}-09-08`;
  const dow = dayOfWeek(d);
  return dow === 1 ? d : addDays(d, 8 - dow);
}

/**
 * Plan gecikmesinin rengi, bütün ekranlarda aynı: 1–2 hafta turuncu (izlenmeli), 3 hafta ve üstü kırmızı (müdahale).
 * `text`: metin rengi; `badge`: rozet zemini + metni. Gecikme yoksa boş.
 */
export const BEHIND_SERIOUS_WEEKS = 3;
export function behindTone(weeks: number) {
  if (weeks <= 0) return { text: "", badge: "" };
  return weeks >= BEHIND_SERIOUS_WEEKS
    ? { text: "text-red-700", badge: "bg-red-50 text-red-700" }
    : { text: "text-amber-700", badge: "bg-amber-50 text-amber-800" };
}
