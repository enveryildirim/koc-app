"use client";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, MoreHorizontal } from "lucide-react";

/** Menü satırı: bağlantı ya da düğme. Silme gibi geri dönüşü olmayan işler `menuItemDanger` kullanır. */
const item = "flex w-full items-center rounded px-3 py-2 text-left text-sm whitespace-nowrap disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent";
export const menuItem = `${item} text-graphite hover:bg-mist focus-visible:bg-mist`;
export const menuItemDanger = `${item} text-red-700 hover:bg-red-50 focus-visible:bg-red-50`;
export const menuDivider = "my-1 border-t border-rule";

/**
 * Sayfa başlığındaki seyrek işler için açılır menü. Kural: başlıkta en çok bir ana ve bir ikincil düğme görünür;
 * gerisi bu menüye girer, silme her zaman menüdedir.
 * `label` verilirse düğme adlı açılır menü olur ("Excel ▾"), verilmezse "⋯" (diğer işlemler).
 * Bağlantıya ya da düğmeye basınca menü kapanır; işi sürerken menüde kalması gereken düğme `data-stay` taşır.
 * Esc ve dışarı tıklama kapatır, odak düğmeye döner.
 */
export default function ActionMenu({ label, title = "Diğer işlemler", alignOnMobile = "right", children }: {
  label?: string;
  title?: string;
  alignOnMobile?: "left" | "right";
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>("a[href], button:not(:disabled)")?.focus();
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

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label ? undefined : title}
        title={label ? undefined : title}
        onClick={() => setOpen((o) => !o)}
        className={`btn-secondary ${label ? "gap-1" : "px-2.5"} ${open ? "ring-lead/60" : ""}`}
      >
        {label ? (
          <>
            {label}
            <ChevronDown aria-hidden="true" size={15} strokeWidth={1.75} className={open ? "rotate-180" : ""} />
          </>
        ) : (
          <MoreHorizontal aria-hidden="true" size={18} strokeWidth={1.75} />
        )}
      </button>
      {open && (
        <div
          ref={panel}
          id={id}
          className={`absolute top-full z-30 mt-1 min-w-52 rounded-md bg-surface p-1 shadow-lg ring-1 ring-rule ${alignOnMobile === "left" ? "left-0 sm:right-0 sm:left-auto" : "right-0"}`}
          onClick={(e) => {
            const hit = (e.target as HTMLElement).closest("a[href], button");
            if (hit && !hit.hasAttribute("data-stay")) setOpen(false);
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
