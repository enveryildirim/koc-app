"use client";

import { useEffect, useRef } from "react";

/**
 * Yatay kayan sekme şeridi. Telefonda sekmeler sığmayınca etkin sekme ekran dışında kalmasın diye
 * açılışta (ve etkin sekme değişince) görünür alana kaydırılır.
 */
export function TabStrip({ active, children }: { active: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = ref.current;
    const tab = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!strip || !tab) return;
    const left = tab.offsetLeft - strip.offsetLeft;
    if (left < strip.scrollLeft || left + tab.offsetWidth > strip.scrollLeft + strip.clientWidth) {
      strip.scrollLeft = left - (strip.clientWidth - tab.offsetWidth) / 2;
    }
  }, [active]);
  return (
    <div ref={ref} className="no-print mb-4 flex gap-1 overflow-x-auto">
      {children}
    </div>
  );
}
