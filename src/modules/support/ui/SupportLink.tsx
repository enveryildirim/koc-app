"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Menüdeki "Destek" bağlantısı. Bulunulan sayfayı `?from=` ile taşır (yeni talep o sayfayla birlikte gönderilir).
 * count: okunmamış yanıtı olan talep sayısı (düzen verir).
 */
export default function SupportLink({ count, className = "" }: { count: number; className?: string }) {
  const path = usePathname();
  const href = path && !path.startsWith("/destek") ? `/destek?from=${encodeURIComponent(path)}` : "/destek";
  return (
    <Link href={href} className={`inline-flex items-center gap-1.5 ${className}`} aria-label={count ? `Destek, ${count} yeni yanıt` : undefined}>
      Destek
      {count > 0 && <span className="num inline-flex min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[11px] leading-5 font-semibold text-white">{count}</span>}
    </Link>
  );
}
