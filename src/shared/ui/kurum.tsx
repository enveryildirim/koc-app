/** Kurum sayfalarında ortak kullanılan küçük sunucu bileşenleri. */
import Link from "next/link";
import { TabStrip } from "./TabStrip";

export function PageHeader({ title, sub, back, actions }: { title: string; sub?: React.ReactNode; back?: { href: string; label: string }; actions?: React.ReactNode }) {
  /*
   * Sıkı başlık: geri bağlantısı, başlık ve açıklama tek satırda; eylemler sağda. Telefonda başlık bloğu tam satırı alır (açıklama dar sütuna sıkışmaz), eylemler alta iner. Geniş ekranda açıklama kırılmaz (sığmayan kısmı
   * üzerine gelince görünür), böylece başlık çizgisi ve eylem düğmeleri her sayfada aynı yükseklikte durur.
   */
  return (
    <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-rule pb-3 sm:min-h-12">
      <div className="flex min-w-0 flex-1 basis-full flex-wrap items-baseline gap-x-3 gap-y-0.5 sm:basis-0 sm:flex-nowrap">
        {back && (
          <Link href={back.href} className="inline-flex items-center gap-0.5 self-center text-[13px] text-lead hover:text-graphite" title={back.label}>
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {back.label}
            <span aria-hidden="true" className="ml-2 h-4 w-px bg-rule" />
          </Link>
        )}
        <h1 className="shrink-0 text-[1.45rem] leading-tight font-semibold">{title}</h1>
        {sub && <p className="min-w-0 text-[13.5px] text-lead sm:truncate" title={typeof sub === "string" ? sub : undefined}>{sub}</p>}
      </div>
      {actions && <div className="flex max-w-full flex-wrap gap-2 sm:shrink-0">{actions}</div>}
    </div>
  );
}

/**
 * Özet sayısı: sakin hücre. Geniş ekranda tek satır (sayı solda, etiket yanında);
 * telefonda dar sütunda etiket kesilmesin diye sayı üstte, etiket ve açıklama altında.
 */
export function Kpi({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-md bg-surface px-3 py-2 ring-1 ring-rule sm:flex-row sm:items-center sm:gap-3">
      {/* Veri yokken "—" soluk ve küçük: boş gösterge sayfanın en güçlü öğesi olmasın */}
      {value === "—" || value === null ? (
        <div className="num text-[1.1rem] leading-none text-lead" aria-label="Veri yok">—</div>
      ) : (
        <div className="num font-display text-[1.4rem] leading-none font-semibold [font-stretch:85%]">{value}</div>
      )}
      <div className="min-w-0 sm:border-l sm:border-rule sm:pl-3">
        <div className="text-[13px] leading-tight font-semibold sm:truncate">{label}</div>
        {hint && <div className="text-xs leading-snug text-lead sm:truncate" title={typeof hint === "string" ? hint : undefined}>{hint}</div>}
      </div>
    </div>
  );
}

/** Boş durum: doldurulmayı bekleyen form alanı gibi kesik çizgili kutu. */
export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-lg border border-dashed border-lead/40 px-6 py-8 text-center text-sm text-lead">{children}</div>;
}

/** Sunucu bileşenlerinde kullanılabilen sekme çubuğu (aktif sekme parametreyle verilir). */
export function Tabs({ tabs, active }: { tabs: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <TabStrip active={active}>
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === active ? "page" : undefined}
          className="tab"
        >
          {t.label}
        </Link>
      ))}
    </TabStrip>
  );
}

export const th = "px-3 py-1.5 text-left text-[12.5px] font-semibold text-lead";
export const td = "px-3 py-1.5";

/**
 * Sayfa yüklenirken gösterilen iskelet (app/…/loading.tsx): başlık çizgisi ve birkaç gri liste satırı. Gerçek düzene (başlık + liste)
 * benzer ki sayfa gelince içerik yerinden zıplamasın.
 */
export function PageSkeleton({ rows = 8 }: { rows?: number }) {
  const bar = "animate-pulse rounded bg-mist";
  return (
    <div role="status" aria-live="polite" aria-label="Yükleniyor">
      <div className="mb-4 flex items-center gap-3 border-b border-rule pb-3">
        <div className={`${bar} h-7 w-56`} />
        <div className={`${bar} h-4 w-80 max-w-[40%]`} />
      </div>
      <div className="card divide-y divide-rule/70">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-3">
            <div className={`${bar} h-4 w-16`} />
            <div className={`${bar} h-4`} style={{ width: `${30 + ((i * 17) % 35)}%` }} />
            <div className={`${bar} ml-auto h-4 w-20`} />
          </div>
        ))}
      </div>
      <span className="sr-only">Yükleniyor…</span>
    </div>
  );
}
