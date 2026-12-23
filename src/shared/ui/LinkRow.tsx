"use client";

import type { MouseEvent, ReactNode } from "react";

/**
 * Her yerine tıklanabilen tablo satırı: tıklama, satırdaki ilk bağlantıya aktarılır. Klavye ve ekran okuyucu için
 * bağlantı tek kalır. Ctrl/Cmd ile tıklama yeni sekmede açar; satırdan metin seçmek sayfayı açmaz.
 */
export function LinkRow({ className = "", children }: { className?: string; children: ReactNode }) {
  function open(e: MouseEvent<HTMLTableRowElement>) {
    if ((e.target as Element).closest("a, button, input, select, textarea, label")) return;
    if (window.getSelection()?.toString()) return;
    e.currentTarget.querySelector("a")?.dispatchEvent(
      new window.MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey }),
    );
  }
  return <tr onClick={open} className={`cursor-pointer hover:bg-paper ${className}`}>{children}</tr>;
}
