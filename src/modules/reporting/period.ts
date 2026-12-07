/** Rapor dönemleri (YYYY-MM-DD) — istemci + sunucu güvenli. */
import { addDays, ymd } from "@/shared/date";

/** Varsayılan dönem: son 30 gün (YYYY-MM-DD). */
export function defaultPeriod() {
  const to = ymd();
  return { from: addDays(to, -30), to };
}

/** Geçersiz/eksik tarihleri varsayılana çeker; from > to ise yer değiştirir. */
export function normalizePeriod(from?: string, to?: string) {
  const d = defaultPeriod();
  const ok = (s?: string): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s).getTime());
  let f = ok(from) ? from : d.from;
  let t = ok(to) ? to : d.to;
  if (f > t) [f, t] = [t, f];
  return { from: f, to: t };
}
