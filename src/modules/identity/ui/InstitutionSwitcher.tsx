"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { send } from "@/shared/ui/request";

type Choice = { id: string; name: string; role: "OWNER" | "MENTOR" | "MEMBER" };

/** Seçilen kuruma geçer; başarılıysa sayfayı yeniden açar, değilse hata iletisini döndürür. */
async function switchTo(institutionId: string, fromPanel: boolean): Promise<string | null> {
  const r = await send<{ role?: string }>("/api/auth/institution", "POST", { institutionId });
  if (!r.ok) return r.error;
  window.location.assign(fromPanel && (r.data.role === "OWNER" || r.data.role === "MENTOR") ? "/kurum" : "/sorular?view=org");
  return null;
}

/** Kurum seçimi formu: seç, "Kurum değiştir" ile geç. Soru havuzu paylaşım ekranı kullanır. */
export default function InstitutionSwitcher({ institutions, activeId, fromPanel = false }: {
  institutions: Choice[]; activeId: string | null; fromPanel?: boolean;
}) {
  const [selected, setSelected] = useState(activeId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!institutions.length || (institutions.length === 1 && activeId)) return null;

  return (
    <form className="space-y-1.5" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      setError("");
      const err = await switchTo(selected, fromPanel);
      if (err) {
        setError(err);
        setBusy(false);
      }
    }}>
      <label className="block text-xs font-semibold text-lead">
        Aktif kurum
        <select className="input mt-1 w-full" value={selected} onChange={(e) => setSelected(e.target.value)} disabled={busy}>
          {!activeId && <option value="">Kurum seçin</option>}
          {institutions.map((institution) => <option key={institution.id} value={institution.id}>{institution.name}</option>)}
        </select>
      </label>
      {selected && selected !== activeId && <button className="btn-secondary w-full" disabled={busy}>Kurum değiştir</button>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </form>
  );
}

/**
 * Kenar çubuğundaki kurum menüsü: logonun altında kurum adı satırı; tıklayınca kurum listesi açılır,
 * bir kuruma tıklamak doğrudan oraya geçer. Ok tuşları listede gezinir, Esc kapatır.
 */
export function InstitutionMenu({ institutions, activeId, fromPanel = false }: {
  institutions: Choice[]; activeId: string | null; fromPanel?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const active = institutions.find((i) => i.id === activeId);

  useEffect(() => {
    if (!open) return;
    const items = () => Array.from(list.current?.querySelectorAll<HTMLButtonElement>("[role=menuitemradio]") ?? []);
    (items().find((el) => el.getAttribute("aria-checked") === "true") ?? items()[0])?.focus();
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const all = items();
        const i = all.indexOf(document.activeElement as HTMLButtonElement);
        all[(i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!institutions.length) return null;

  async function choose(id: string) {
    if (id === activeId) return setOpen(false);
    setBusyId(id);
    setError("");
    const err = await switchTo(id, fromPanel);
    if (err) {
      setError(err);
      setBusyId(null);
    }
  }

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        data-switcher-trigger
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Kurum: ${active?.name ?? "seçilmedi"}. Kurum değiştir`}
        onClick={() => setOpen((o) => !o)}
        className={`group flex w-full items-start gap-1.5 rounded-md px-2 py-1 text-left text-[13.5px] leading-snug text-graphite hover:bg-surface/70 ${open ? "bg-surface/70" : ""}`}
      >
        <span className="line-clamp-2 min-w-0 flex-1">{active?.name ?? "Kurum seçin"}</span>
        <ChevronsUpDown aria-hidden="true" size={15} strokeWidth={1.75} className="mt-0.5 shrink-0 text-lead group-hover:text-graphite" />
      </button>
      {open && (
        <div
          ref={list}
          role="menu"
          aria-label="Kurumlarım"
          className="absolute inset-x-0 top-full z-20 mt-1 rounded-lg bg-surface p-1 shadow-[0_6px_20px_-8px_rgb(38_42_46/0.25)] ring-1 ring-rule"
        >
          {institutions.map((i) => {
            const current = i.id === activeId;
            return (
              <button
                key={i.id}
                type="button"
                role="menuitemradio"
                aria-checked={current}
                disabled={busyId !== null}
                onClick={() => choose(i.id)}
                className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-[13.5px] leading-snug text-graphite hover:bg-sidebar focus-visible:bg-sidebar disabled:opacity-60"
              >
                <span className="min-w-0 flex-1">
                  <span className={current ? "font-semibold" : ""}>{i.name}</span>
                  {i.role !== "OWNER" && <span className="block text-[12px] text-lead">{i.role === "MENTOR" ? "Etüt mesulü" : "Üye"}</span>}
                  {busyId === i.id && <span className="block text-[12px] text-lead">Geçiliyor…</span>}
                </span>
                {current && <Check aria-hidden="true" size={15} strokeWidth={2} className="mt-0.5 shrink-0 text-brand-600" />}
              </button>
            );
          })}
        </div>
      )}
      {error && <p role="alert" className="px-2 pt-1 text-[13px] text-red-700">{error}</p>}
    </div>
  );
}
