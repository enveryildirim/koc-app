"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnswerRow } from "./Logo";
import ThemeToggle from "./ThemeToggle";
import { LogoutAllButton } from "./LogoutAllButton";
import { LinkPending } from "./LinkPending";

/**
 * Menü işe göre gruplanır: günlük bilgi girişi ve takibat üstte; yılda birkaç kez yapılan tanımlar
 * (öğrenci, sınıf, öğretmen, program, takvim…) en altta "Yönetim"de.
 * Aktif madde doldurulmuş bir cevap baloncuğuyla gösterilir.
 */
export const GROUPS: { title: string; links: [string, string][] }[] = [
  { title: "Bugün", links: [["/kurum", "Özet"]] },
  { title: "Veri girişi", links: [["/kurum/yoklama", "Yoklama"], ["/kurum/degerlendirme", "Değerlendirme"], ["/kurum/odevler", "Ödevler"], ["/kurum/denemeler", "Denemeler ve optik"]] },
  { title: "Takibat", links: [["/kurum/takip", "Takip"], ["/kurum/analiz", "Analiz"], ["/kurum/veli-karnesi", "Veli karnesi"], ["/kurum/veli-bulteni", "Haftalık veli raporu"]] },
  { title: "Araçlar", links: [["/kurum/soru-havuzu", "Soru havuzu"]] },
  {
    title: "Yönetim",
    links: [
      ["/kurum/egitim-yillari", "Eğitim yılları"], ["/kurum/ogrenciler", "Öğrenciler"], ["/kurum/personel", "Personel"], ["/kurum/siniflar", "Sınıflar"], ["/kurum/dersler", "Dersler"], ["/kurum/ders-programi", "Ders programı"],
      ["/kurum/takvim", "Takvim ve planlar"], ["/kurum/mufredat", "Müfredat"], ["/kurum/puan-cetvelleri", "Puan cetvelleri"],
    ],
  },
];

/** Menüde ayrı maddesi olmayan sayfalar: hangi maddenin altında sayılır. */
const ALIASES: Record<string, string[]> = {
  "/kurum/analiz": ["/kurum/raporlar"], // devam raporları Analiz'in sekmesi
  "/kurum/personel": ["/kurum/ders-programi/ogretmen/", "/kurum/ogretmenler"], // öğretmen ayrıntısı, eski adres
};

function useIsActive() {
  const path = usePathname();
  const isActive = (href: string) => {
    if (href === "/kurum") return path === href;
    if (href === "/kurum/ders-programi" && path.startsWith("/kurum/ders-programi/ogretmen/")) return false;
    return path.startsWith(href) || (ALIASES[href] ?? []).some((p) => path.startsWith(p));
  };
  return { path, isActive };
}

export default function OrgNav() {
  const { isActive } = useIsActive();
  return (
    <nav aria-label="Kurum menüsü" className="no-print flex flex-col gap-2">
      {GROUPS.map((g) => (
        <div key={g.title} className="flex flex-col gap-0.5">
          {g.title !== "Bugün" && <div className="px-2 pb-0.5 text-xs text-lead">{g.title}</div>}
          {g.links.map(([href, label]) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`nav-link group flex shrink-0 items-center gap-2.5 rounded-md px-2 py-[2px] text-[14px] ${
                  active ? "bg-surface font-semibold text-graphite ring-1 ring-rule" : "text-graphite/80 hover:bg-surface/60 hover:text-graphite"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`nav-dot size-2 shrink-0 rounded-full border-[1.5px] ${
                    active ? "border-graphite bg-graphite" : "border-ink/45 group-hover:border-graphite"
                  }`}
                />
                {label}
                <LinkPending />
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/**
 * Telefonda, tablette ve küçük dizüstünde (1280 pikselden dar) kenar çubuğu yerine: kurum adı ve bulunulan sayfa tek satırda, menü düğmesiyle açılan gruplu liste.
 * Sayfa değişince menü kendiliğinden kapanır.
 */
export function OrgMobileBar({ org, email, add, switcher, account = false }: { org: string; email: string; add?: React.ReactNode; switcher?: React.ReactNode; account?: boolean }) {
  const { path, isActive } = useIsActive();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const desktop = window.matchMedia("(min-width: 80rem)");
    const onResize = () => { if (desktop.matches) setOpen(false); };
    const overflow = document.body.style.overflow;
    document.addEventListener("keydown", onKey);
    desktop.addEventListener("change", onResize);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      desktop.removeEventListener("change", onResize);
      document.body.style.overflow = overflow;
    };
  }, [open]);
  const current = GROUPS.flatMap((g) => g.links).find(([href]) => isActive(href))?.[1];

  return (
    <div className="no-print sticky top-0 z-30 xl:hidden">
      <div className="flex h-12 items-center gap-3 border-b border-rule bg-sidebar/95 px-4 backdrop-blur">
        <Link href="/kurum" aria-label="DersTakip ana sayfa" className="flex items-center gap-2">
          <AnswerRow size={8} />
          <span className="font-display text-[1.05rem] leading-none font-semibold [font-stretch:80%]">DersTakip</span>
        </Link>
        {current && <span className="min-w-0 truncate border-l border-rule pl-3 text-[13.5px] text-lead">{current}</span>}
        {add && <span className="ml-auto">{add}</span>}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="kurum-mobil-menu"
          className={`-mr-2 ${add ? "" : "ml-auto"} inline-flex size-10 items-center justify-center rounded-md text-graphite hover:bg-surface`}
        >
          <span className="sr-only">{open ? "Menüyü kapat" : "Menüyü aç"}</span>
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            {open ? (
              <path d="M5 5l10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            ) : (
              <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            )}
          </svg>
        </button>
      </div>

      {open && (
        <>
          <button type="button" aria-label="Menüyü kapat" onClick={() => setOpen(false)} className="fixed inset-0 top-12 bg-graphite/25" />
          <div id="kurum-mobil-menu" className="absolute inset-x-0 top-12 max-h-[calc(100dvh-3rem)] overflow-y-auto border-b border-rule bg-sidebar px-3 pt-3 pb-4 shadow-lg">
            <div className="px-2 pb-3 text-[13px] text-lead">{org}</div>
            {switcher && <div className="mx-2 mb-3 max-w-xs">{switcher}</div>}
            <nav aria-label="Kurum menüsü" className="grid grid-cols-2 gap-x-2 gap-y-3.5">
              {GROUPS.map((g) => (
                <div key={g.title} className="flex flex-col gap-0.5">
                  <div className="px-2 pb-0.5 text-xs text-lead">{g.title}</div>
                  {g.links.map(([href, label]) => {
                    const active = isActive(href);
                    return (
                      <Link
                        key={href}
                        href={href}
                        aria-current={active ? "page" : undefined}
                        className={`nav-link flex min-h-10 items-center gap-2 rounded-md px-2 text-[14px] ${
                          active ? "bg-surface font-semibold ring-1 ring-rule" : "text-graphite/85"
                        }`}
                      >
                        <span aria-hidden="true" className={`nav-dot size-2 shrink-0 rounded-full border-[1.5px] ${active ? "border-graphite bg-graphite" : "border-ink/45"}`} />
                        {label}
                        <LinkPending />
                      </Link>
                    );
                  })}
                </div>
              ))}
            </nav>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-rule px-2 pt-3 text-[13px]">
              <span className="min-w-0 flex-1 truncate text-lead">{email}</span>
              <ThemeToggle />
              <form action="/api/auth/logout" method="post">
                <button className="font-semibold text-graphite">Çıkış yap</button>
              </form>
            </div>
            {account && <LogoutAllButton className="px-2 pt-2" />}
          </div>
        </>
      )}
    </div>
  );
}
