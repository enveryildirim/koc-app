"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { MANAGED_BANK } from "./QuestionBankTabs";

export default function BankActions() {
  const actions = useRef<HTMLDivElement>(null);
  const close = () => actions.current?.querySelector("details[open]")?.removeAttribute("open");

  useEffect(() => {
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !actions.current?.contains(event.target)) close();
    };
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, []);

  const entry = "block rounded px-3 py-2 text-sm text-graphite hover:bg-mist";
  const menu = "absolute right-0 top-full z-30 mt-1 min-w-56 rounded-md border border-rule bg-surface p-1 shadow-lg";

  return (
    <div
      ref={actions}
      className="flex flex-wrap items-center gap-1.5 sm:gap-2"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        const open = actions.current?.querySelector("details[open]");
        close();
        open?.querySelector("summary")?.focus();
      }}
    >
      <Link href="/kurum/denemeler/havuzdan" className="btn-secondary px-2 whitespace-nowrap sm:px-3">Havuzdan sınav</Link>
      <details name="soru-havuzu-eylemleri" className="group relative">
        <summary className="btn-primary cursor-pointer list-none px-2 whitespace-nowrap sm:px-3 [&::-webkit-details-marker]:hidden">
          + Soru ekle
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" className="group-open:rotate-180">
            <path d="m3 4.5 3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </summary>
        <div className={menu}>
          <Link className={entry} onClick={close} href={`${MANAGED_BANK}/yaz`}>Soru yaz</Link>
          <Link className={entry} onClick={close} href={`${MANAGED_BANK}/yaz?mode=paste`}>Word’den yapıştır</Link>
          <Link className={entry} onClick={close} href={`${MANAGED_BANK}/kaynaklar`}>PDF veya fotoğraftan kes</Link>
        </div>
      </details>
      <details name="soru-havuzu-eylemleri" className="relative">
        <summary aria-label="Diğer işlemler" title="Diğer işlemler" className="btn-secondary cursor-pointer list-none px-2.5 [&::-webkit-details-marker]:hidden">…</summary>
        <div className={menu}>
          <Link className={entry} onClick={close} href={`${MANAGED_BANK}/baglanti`}>Yapay zekâ bağlantısı</Link>
        </div>
      </details>
    </div>
  );
}
