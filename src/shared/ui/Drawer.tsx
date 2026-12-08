"use client";
import { useEffect, useRef } from "react";

/**
 * Panel formlarında Enter ile kaydetme (gizli gönder düğmesi yerine; ekran okuyucuda ikinci "Kaydet" görünmesin).
 * Çok satırlı alanlarda ve seçim kutularında Enter kendi işini yapar.
 */
export const enterSubmits = (submit: () => void) => (e: React.KeyboardEvent<HTMLElement>) => {
  const t = e.target as HTMLElement;
  if (e.key !== "Enter" || e.shiftKey || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.tagName === "BUTTON") return;
  e.preventDefault();
  submit();
};

/**
 * Yan panel: listeden ayrılmadan kayıt ekleme / düzenleme.
 * Masaüstünde sağdan açılır (liste arkada görünür kalır), telefonda tam ekran.
 * Esc ya da arka plana tıklama kapatır; açılınca paneldeki ilk alana odaklanır.
 * placement="sheet": telefonda tam ekran yerine alttan açılan sayfa (yardım paneli gibi okumalık içerik için).
 * Yönetim ekranlarındaki ortak ekleme kalıbı: başlıkta "+ Ekle" → panel → Kaydet → listede yeni satır vurgulanır.
 */
export default function Drawer({
  open,
  title,
  onClose,
  children,
  footer,
  size = "default",
  initialFocus = "field",
  placement = "side",
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Altta sabit düğmeler (Kaydet, Kaydet ve yenisini ekle, Vazgeç) */
  footer?: React.ReactNode;
  size?: "default" | "wide";
  initialFocus?: "field" | "close";
  placement?: "side" | "sheet";
}) {
  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  // onClose her çizimde yeni olabilir; etki yalnızca açılıp kapanınca çalışsın (odak her tuşta başa dönmesin)
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", onKey);
    const field = initialFocus === "field" ? panel.current?.querySelector<HTMLElement>("input, select, textarea") : null;
    (field ?? closeButton.current)?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [open, initialFocus]);

  if (!open) return null;
  return (
    <div className={`fixed inset-0 z-50 flex justify-end bg-black/30 ${placement === "sheet" ? "items-end sm:items-stretch" : ""}`} onClick={onClose}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex w-full flex-col bg-surface shadow-xl ${size === "wide" ? "sm:max-w-[42rem]" : "sm:max-w-[420px]"} ${placement === "sheet" ? "max-h-[85dvh] rounded-t-xl sm:h-full sm:max-h-none sm:rounded-none" : "h-full"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-rule px-5 py-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button ref={closeButton} type="button" className="rounded p-1 text-lead hover:bg-paper hover:text-graphite" onClick={onClose} aria-label="Kapat">
            <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap items-center gap-2 border-t border-rule px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}
