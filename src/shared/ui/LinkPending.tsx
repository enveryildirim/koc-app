"use client";

import { useLinkStatus } from "next/link";

/**
 * Bir <Link>'in içine konur; bağlantıya tıklanıp yeni sayfa beklenirken görünmez bir işaret basar. Görünümü
 * bağlantının kendisi CSS'te `:has(> .link-pending)` ile değiştirir (globals.css): tıklanan menü öğesi ya da sekme
 * hemen "seçiliyor" görünür. Sayfa geçişinde iskelet (Suspense) kullanılmaz; iskelet React'ın içeriği ~300 ms
 * bekletmesine yol açıyordu (bkz. ARCHITECTURE.md "Sayfa geçişi").
 */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return pending ? <span aria-hidden="true" className="link-pending" /> : null;
}
