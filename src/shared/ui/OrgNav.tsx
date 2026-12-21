"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BookOpen, BookOpenCheck, CalendarClock, CalendarDays, CalendarRange, ChartColumn, DoorOpen, FileCheck2, GraduationCap,
  IdCard, LayoutDashboard, Library, ListTree, MessageSquareText, NotebookPen, Activity, PlugZap, UserCheck, ClipboardList, CloudDownload, Ruler, Circle, ListChecks, Target, ScrollText, TrendingUp, School, CalendarX,
  type LucideIcon,
} from "lucide-react";
import { MCP_SETTINGS_PATH } from "@/shared/mcp";
import { AnswerRow } from "./Logo";
import ThemeToggle from "./ThemeToggle";
import { LogoutAllButton } from "./LogoutAllButton";
import { LinkPending } from "./LinkPending";
import { sourceUrl } from "@/shared/source-code";

/** Menü grubu: [adres, ad] çiftleri. Liste birimin türüne göre sunucuda hesaplanır (app/kurum/_turler) ve parametre olarak gelir. */
export type NavGroup = { title: string; links: [string, string][] };

/** Yalnız kurum yöneticisinin gördüğü sayfalar (etüt mesulü menüde ve aramada görmez; sayfalar da yönlendirir). */
export const MANAGER_ONLY = new Set(["/kurum/personel", "/kurum/egitim-yillari", "/kurum/mufredat", "/kurum/ogrenciler/donem-dersleri", "/kurum/ogrenciler/aol-aktarimi"]);

/** Kullanıcının göreceği menü grupları. */
export function navGroups(groups: NavGroup[], manager: boolean) {
  return manager ? groups : groups
    .map((g) => ({ ...g, links: g.links.filter(([href]) => !MANAGER_ONLY.has(href)) }))
    .filter((g) => g.links.length > 0);
}

/** Menü maddelerinin ikonları (adrese göre). Listede olmayan adres genel ikonu alır. */
const ICONS: Record<string, LucideIcon> = {
  "/kurum": LayoutDashboard,
  "/kurum/yoklama": UserCheck,
  "/kurum/degerlendirme": NotebookPen,
  "/kurum/hazirlik": Target,
  "/kurum/ezber": ListChecks,
  "/kurum/okul-notlari": School,
  "/kurum/okul-devamsizligi": CalendarX,
  "/kurum/odevler": BookOpenCheck,
  "/kurum/denemeler": FileCheck2,
  "/kurum/soru-havuzu": Library,
  [MCP_SETTINGS_PATH]: PlugZap,
  "/kurum/takip": Activity,
  "/kurum/analiz": ChartColumn,
  "/kurum/veli-karnesi": MessageSquareText,
  "/kurum/devre-karnesi": ScrollText,
  "/kurum/seviye-gecisi": TrendingUp,
  "/kurum/ders-programi": CalendarClock,
  "/kurum/takvim": CalendarDays,
  "/kurum/ogrenciler": GraduationCap,
  "/kurum/siniflar": DoorOpen,
  "/kurum/personel": IdCard,
  "/kurum/dersler": BookOpen,
  "/kurum/egitim-yillari": CalendarRange,
  "/kurum/mufredat": ListTree,
  "/kurum/ogrenciler/donem-dersleri": ClipboardList,
  "/kurum/ogrenciler/aol-aktarimi": CloudDownload,
  "/kurum/dersler?view=catalog": BookOpen,
  "/kurum/puan-cetvelleri": Ruler,
};

function NavIcon({ href, active }: { href: string; active: boolean }) {
  const Icon = ICONS[href] ?? Circle;
  return <Icon aria-hidden="true" size={17} strokeWidth={1.75} className={`nav-icon shrink-0 ${active || href === MCP_SETTINGS_PATH ? "text-brand-600" : "text-lead group-hover:text-graphite"}`} />;
}

/** Menüde ayrı maddesi olmayan sayfalar: hangi maddenin altında sayılır. */
const ALIASES: Record<string, string[]> = {
  "/kurum/analiz": ["/kurum/raporlar"],
  "/kurum/degerlendirme": ["/kurum/puan-cetvelleri"],
  "/kurum/veli-karnesi": ["/kurum/veli-bulteni"],
  "/kurum/personel": ["/kurum/ders-programi/ogretmen/", "/kurum/ogretmenler"], // öğretmen ayrıntısı, eski adres
};

/**
 * Etkin madde. Adresin sorgu kısmı karşılaştırmaya girmez ("/kurum/dersler?view=catalog" Dersler sayfasıdır). Bir adres
 * birden çok maddeye uyuyorsa en uzun olan seçilir ("/kurum/ogrenciler/donem-dersleri" Öğrenciler değil, Dönem dersleri).
 */
function useIsActive(groups: NavGroup[]) {
  const path = usePathname();
  const matches = (href: string) => {
    const base = href.split("?")[0];
    if (base === "/kurum") return path === base;
    if (base === "/kurum/ders-programi" && path.startsWith("/kurum/ders-programi/ogretmen/")) return false;
    return path.startsWith(base) || (ALIASES[base] ?? []).some((p) => path.startsWith(p));
  };
  const hrefs = groups.flatMap((g) => g.links.map(([href]) => href));
  const isActive = (href: string) => {
    if (!matches(href)) return false;
    const length = href.split("?")[0].length;
    return !hrefs.some((other) => other !== href && other.split("?")[0].length > length && matches(other));
  };
  return { path, isActive };
}

/** Kenar çubuğu menüsü. `collapsed`: dar şerit, yalnız ikonlar (ad ipucu ve ekran okuyucu için kalır). */
export default function OrgNav({ nav, collapsed = false, manager = true }: { nav: NavGroup[]; collapsed?: boolean; manager?: boolean }) {
  const groups = navGroups(nav, manager);
  const { isActive } = useIsActive(groups);
  return (
    <nav aria-label="Kurum menüsü" className={`no-print flex flex-col ${collapsed ? "items-center gap-1.5" : "gap-2.5"}`}>
      {groups.map((g, i) => (
        <div key={g.title} role="group" aria-label={g.title} className={`flex flex-col gap-px ${collapsed && i > 0 ? "border-t border-rule pt-1.5" : ""}`}>
          {!collapsed && <div className="px-2 pb-1 text-xs font-semibold text-lead">{g.title}</div>}
          {g.links.map(([href, label]) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                aria-label={collapsed ? label : undefined}
                title={collapsed ? label : undefined}
                className={`nav-link group flex shrink-0 items-center rounded-md text-[14px] ${collapsed ? "size-9 justify-center" : "h-[30px] gap-2.5 px-2"} ${
                  active ? "bg-surface font-semibold text-graphite ring-1 ring-rule" : "text-graphite/85 hover:bg-surface/60 hover:text-graphite"
                }`}
              >
                <NavIcon href={href} active={active} />
                {!collapsed && <span className="truncate">{label}</span>}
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
 * Dar ekranlarda kurum adı, bulunulan sayfa ve gruplu listeyi açan menü düğmesi.
 * Sayfa değişince menü kendiliğinden kapanır.
 */
export function OrgMobileBar({ nav, org, email, version, add, switcher, support, account = false, manager = true }: { nav: NavGroup[]; org: string; email: string; version: string; add?: React.ReactNode; switcher?: React.ReactNode; support?: React.ReactNode; account?: boolean; manager?: boolean }) {
  const groups = navGroups(nav, manager);
  const { path, isActive } = useIsActive(groups);
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const desktop = window.matchMedia("(min-width: 64rem)");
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
  const current = groups.flatMap((g) => g.links).find(([href]) => isActive(href))?.[1];

  return (
    <div className="no-print sticky top-0 z-30 lg:hidden">
      <div className="flex h-12 items-center gap-2 border-b border-rule bg-sidebar/95 px-4 backdrop-blur min-[375px]:gap-3">
        <Link href="/kurum" aria-label="DersTakip ana sayfa" className="flex items-center gap-2">
          <AnswerRow size={8} />
          <span className="font-display text-[1.05rem] leading-none font-semibold [font-stretch:80%]">DersTakip</span>
        </Link>
        {current && <span className="hidden min-w-0 truncate border-l border-rule pl-3 text-[13.5px] text-lead min-[375px]:block">{current}</span>}
        {add && <span className="ml-auto">{add}</span>}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={open ? "kurum-mobil-menu" : undefined}
          aria-label={open ? "Menüyü kapat" : "Menüyü aç"}
          className={`-mr-2 ${add ? "" : "ml-auto"} inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-graphite hover:bg-surface`}
        >
          Menü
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
            {switcher ? <div className="mb-3 max-w-xs">{switcher}</div> : <div className="px-2 pb-3 text-[13px] text-lead">{org}</div>}
            <nav aria-label="Kurum menüsü" className="grid grid-cols-2 gap-x-2 gap-y-3.5">
              {groups.map((g) => (
                <div key={g.title} className="flex flex-col gap-0.5">
                  <div className="px-2 pb-0.5 text-xs font-semibold text-lead">{g.title}</div>
                  {g.links.map(([href, label]) => {
                    const active = isActive(href);
                    return (
                      <Link
                        key={href}
                        href={href}
                        aria-current={active ? "page" : undefined}
                        className={`nav-link group flex min-h-10 items-center gap-2 rounded-md px-2 text-[14px] ${
                          active ? "bg-surface font-semibold ring-1 ring-rule" : "text-graphite/85"
                        }`}
                      >
                        <NavIcon href={href} active={active} />
                        <span className="min-w-0">{label}</span>
                        <LinkPending />
                      </Link>
                    );
                  })}
                </div>
              ))}
            </nav>
            {support && <div className="mt-4 border-t border-rule px-2 pt-3 text-[14px] font-semibold text-graphite">{support}</div>}
            <div className={`${support ? "mt-3" : "mt-4 border-t border-rule pt-3"} flex items-center justify-between gap-3 px-2 text-[13px]`}>
              <span className="min-w-0 flex-1 truncate text-lead">{email}</span>
              <ThemeToggle />
              <form action="/api/auth/logout" method="post">
                <button className="font-semibold text-graphite">Çıkış yap</button>
              </form>
            </div>
            {account && <LogoutAllButton className="px-2 pt-2" />}
            <p className="mt-2 px-2 text-xs text-lead">v{version} · <a href={sourceUrl(version)} target="_blank" rel="noreferrer" className="underline-offset-2 hover:text-graphite hover:underline">Kaynak kodu</a></p>
          </div>
        </>
      )}
    </div>
  );
}
