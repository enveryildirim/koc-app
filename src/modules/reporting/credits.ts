/**
 * Açık lise kredi ve mezuniyet hesabı: saf kurallar (istemci ve sunucu için güvenli).
 * Varsayılanlar mevzuattan (Açık Öğretim Kurumları Yönetmeliği, 2024): mezuniyet 170 kredi, dönemde en çok 35 kredi.
 * Birim ayarıdır (kurum türleri planı, 4a kararları).
 */
import { OFFICIAL_PASS_SCORE } from "@/modules/enrollment";

export type GraduationSettings = { required: number; termMax: number };
export const GRADUATION_DEFAULTS: GraduationSettings = { required: 170, termMax: 35 };

export function normalizeGraduation(raw: unknown): GraduationSettings {
  if (!raw || typeof raw !== "object") return GRADUATION_DEFAULTS;
  const { required, termMax } = raw as Record<string, unknown>;
  const ok = (n: unknown, max: number): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= max;
  return ok(required, 400) && ok(termMax, 100) ? { required, termMax } : GRADUATION_DEFAULTS;
}

type Course = { scope: string; year: number; term: number; subjectId: string; code: string; name: string; credit: number | null; official?: number | null };
export type CreditCourse = { subjectId: string; code: string; name: string; credit: number | null; year: number; term: number; official?: number | null };

/**
 * Öğrencinin kredi durumu. Bir ders resmî sınavda bir kez geçildiyse kazanılmıştır (kredi o dönemin kaydından,
 * yoksa dersin başka dönemdeki kaydından). Geçilmeyen dersler: şu anki dönemde sonucu beklenenler (`inProgress`),
 * son sonucu kaldı/girmedi olanlar (`failed`), geçmiş dönemde alınıp sonucu girilmeyenler (`noResult`).
 * Öneri: kalınan dersler, en eski dönemden başlayıp aynı dönemde krediye göre büyükten küçüğe, dönem kredi sınırına
 * kadar (`suggested`); sığmayanlar `later`. Kredisi bilinmeyen ders 0 sayılır ve `unknownCredit` artar.
 */
export function creditSummary(record: { priorCredit: number | null; courses: Course[] }, settings: GraduationSettings, currentScope?: string | null) {
  const bySubject = new Map<string, Course[]>();
  for (const c of record.courses) bySubject.set(c.subjectId, [...(bySubject.get(c.subjectId) ?? []), c]);
  let earnedHere = 0;
  let unknownCredit = 0;
  let passedCount = 0;
  const inProgress: CreditCourse[] = [];
  const failed: CreditCourse[] = [];
  const noResult: CreditCourse[] = [];
  const view = (c: Course, credit: number | null): CreditCourse => ({ subjectId: c.subjectId, code: c.code, name: c.name, credit, year: c.year, term: c.term, official: c.official });
  for (const rows of bySubject.values()) {
    rows.sort((a, b) => a.year - b.year || a.term - b.term);
    const known = rows.find((r) => r.credit !== null)?.credit ?? null;
    const passed = rows.find((r) => typeof r.official === "number" && r.official >= OFFICIAL_PASS_SCORE);
    if (passed) {
      const credit = passed.credit ?? known;
      if (credit === null) unknownCredit++;
      earnedHere += credit ?? 0;
      passedCount++;
      continue;
    }
    const current = rows.find((r) => r.scope === currentScope && r.official === undefined);
    const last = [...rows].reverse().find((r) => r.official !== undefined);
    if (current) inProgress.push(view(current, current.credit ?? known));
    else if (last) failed.push(view(last, last.credit ?? known));
    else noResult.push(view(rows[rows.length - 1], known));
  }
  failed.sort((a, b) => a.year - b.year || a.term - b.term || (b.credit ?? 0) - (a.credit ?? 0) || a.name.localeCompare(b.name, "tr"));
  const suggested: CreditCourse[] = [];
  const later: CreditCourse[] = [];
  let suggestedCredit = 0;
  for (const c of failed) {
    if (c.credit === null) unknownCredit++;
    if (suggestedCredit + (c.credit ?? 0) <= settings.termMax) {
      suggested.push(c);
      suggestedCredit += c.credit ?? 0;
    } else later.push(c);
  }
  const sum = (list: CreditCourse[]) => list.reduce((n, c) => n + (c.credit ?? 0), 0);
  const total = (record.priorCredit ?? 0) + earnedHere;
  return {
    prior: record.priorCredit, earnedHere, passedCount, total, remaining: Math.max(0, settings.required - total), required: settings.required,
    inProgress, inProgressCredit: sum(inProgress), failed, failedCredit: sum(failed), noResult,
    suggested, suggestedCredit, later, unknownCredit,
    /** Bu dönemki dersler geçilirse mezuniyete kalan. */
    remainingAfterCurrent: Math.max(0, settings.required - total - sum(inProgress)),
  };
}

export type CreditSummary = ReturnType<typeof creditSummary>;
