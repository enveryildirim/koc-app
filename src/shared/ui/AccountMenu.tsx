"use client";

import { useEffect, useRef, useState } from "react";
import { LogOut, MonitorSmartphone, MoreHorizontal } from "lucide-react";
import ThemeToggle from "./ThemeToggle";

/**
 * Kenar çubuğunun en altı: hesap satırı (e-posta) ve "⋯" düğmesi. Tema, çıkış ve tüm cihazlardan çıkış
 * düğmenin açtığı menüdedir; menü yukarı doğru açılır. Esc ve dışarı tıklama kapatır.
 * `logoutAll`: hesapla girenler için (kişisel linkle gelen etüt mesulünde yok).
 */
export default function AccountMenu({ who, logoutAll }: { who: string; logoutAll: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>("button")?.focus();
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const row = "flex h-[32px] w-full items-center gap-2.5 rounded-md px-2 text-left text-[14px] text-graphite hover:bg-sidebar focus-visible:bg-sidebar";
  return (
    <div ref={root} className="relative">
      <div className="flex items-center gap-1">
        <span className="min-w-0 flex-1 truncate px-2 text-[13px] text-lead" title={who}>{who}</span>
        <button
          ref={trigger}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label="Hesap menüsü"
          title="Tema ve çıkış"
          onClick={() => setOpen((o) => !o)}
          className={`inline-flex size-8 shrink-0 items-center justify-center rounded-md text-lead hover:bg-surface hover:text-graphite ${open ? "bg-surface text-graphite" : ""}`}
        >
          <MoreHorizontal aria-hidden="true" size={18} strokeWidth={1.75} />
        </button>
      </div>
      {open && (
        <div
          ref={menu}
          role="menu"
          aria-label="Hesap"
          className="absolute inset-x-0 bottom-full z-20 mb-1 rounded-lg bg-surface p-1 shadow-[0_-6px_20px_-8px_rgb(38_42_46/0.25)] ring-1 ring-rule"
        >
          <ThemeToggle withLabel className={`${row} [&>svg]:size-[17px]`} />
          <div className="my-1 border-t border-rule" />
          <form action="/api/auth/logout" method="post">
            <button role="menuitem" className={`${row} font-semibold`}>
              <LogOut aria-hidden="true" size={17} strokeWidth={1.75} className="shrink-0 text-lead" />
              Çıkış
            </button>
          </form>
          {logoutAll && (
            <form
              action="/api/auth/logout-all"
              method="post"
              onSubmit={(e) => {
                if (!confirm("Bu cihaz dahil bütün cihazlardaki oturumlar ve yapay zekâ bağlantıları kapanacak. Devam edilsin mi?")) e.preventDefault();
              }}
            >
              <button role="menuitem" className={row}>
                <MonitorSmartphone aria-hidden="true" size={17} strokeWidth={1.75} className="shrink-0 text-lead" />
                Tüm cihazlardan çık
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
