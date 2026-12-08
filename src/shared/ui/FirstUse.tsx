import type { ReactNode } from "react";

/**
 * İlk kullanım ekranı: sayfada henüz hiç kayıt yokken boş kutu yerine gösterilir. Sayfanın ne işe yaradığını,
 * nasıl başlanacağını (en çok üç adım) ve ilk eylemi verir. Süzgeç sonucu boşsa `Empty` kullanılır.
 * Sunucu ve istemci bileşenlerinde kullanılabilir.
 */
export default function FirstUse({ title, children, steps, actions }: { title: string; children: ReactNode; steps?: ReactNode[]; actions?: ReactNode }) {
  return (
    <section className="rounded-lg border border-rule border-l-[3px] border-l-ink bg-surface px-5 py-5 sm:px-6">
      <h2 className="text-lg leading-tight font-semibold">{title}</h2>
      <div className="mt-1.5 max-w-[64ch] text-sm leading-relaxed text-lead">{children}</div>
      {steps && steps.length > 0 && (
        <ol className="mt-3 max-w-[64ch] space-y-1.5 text-sm text-graphite">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-2.5">
              <span aria-hidden="true" className="num mt-px inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-lead ring-1 ring-rule">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      )}
      {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
    </section>
  );
}
