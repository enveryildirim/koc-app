"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LifeBuoy, LogOut } from "lucide-react";
import OrgNav, { OrgMobileBar } from "./OrgNav";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";
import { LogoutAllButton } from "./LogoutAllButton";

/**
 * Kurum panelinin çerçevesi: solda gruplu kenar çubuğu, sağda sayfa. 1024 pikselden dar ekranda
 * kenar çubuğu yerine menü düğmesiyle açılıp kapanan üst çubuk gelir.
 * /kurum düzeni kullanır; kullanıcıyı çağıran düzen verir.
 */
type ShellUser = { name: string; email: string; staff?: { name: string } | null };
const SIDEBAR_KEY = "kurum-sidebar-collapsed";

/**
 * `add` / `addCompact`: kenar çubuğu ve telefon üst çubuğundaki araçlar (arama); düzen verir.
 * `support`: menünün altındaki destek bağlantısı (hesapla girenlere; düzen verir).
 */
export default function OrgShell({ user, children, add, addCompact, switcher, support }: { user: ShellUser; children: React.ReactNode; add?: React.ReactNode; addCompact?: React.ReactNode; switcher?: React.ReactNode; support?: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(SIDEBAR_KEY) === "true");
    } catch {}
  }, []);

  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(SIDEBAR_KEY, String(next));
    } catch {}
  }

  const who = user.staff ? `${user.staff.name} · etüt mesulü` : user.email;
  const toggleLabel = collapsed ? "Sol menüyü aç" : "Sol menüyü kapat";
  return (
    <div className="lg:grid lg:min-h-screen lg:grid-cols-[auto_minmax(0,1fr)] print:block">
      <OrgMobileBar org={user.name} email={who} add={addCompact} switcher={switcher} support={support} account={!user.staff} />
      <aside
        data-collapsed={collapsed}
        className={`group/sidebar no-print hidden border-r border-rule bg-sidebar py-3 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:gap-3 ${collapsed ? "w-16 px-2" : "w-60 px-3"}`}
      >
        <div className={`flex items-start ${collapsed ? "justify-center" : "justify-between gap-1"}`}>
          {!collapsed && (
            <Link href="/kurum" className="min-w-0 px-2" title={user.name}>
              {/* Kurum seçici varsa kurum adı orada görünür; burada tekrarlanmaz */}
              <Logo sub={switcher ? undefined : user.name} wrapSub />
            </Link>
          )}
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-controls="kurum-sol-menu"
            aria-label={toggleLabel}
            title={toggleLabel}
            onClick={toggleSidebar}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-lead hover:bg-surface hover:text-graphite"
          >
            <svg width="19" height="19" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="3.5" width="16" height="13" rx="2" />
              <path d="M7 4v12" />
              <path d={collapsed ? "m11 8 2 2-2 2" : "m13 8-2 2 2 2"} />
            </svg>
          </button>
        </div>
        {!collapsed && switcher && <div className="px-1">{switcher}</div>}
        {add && <div className={collapsed ? "flex justify-center" : "px-1"}>{add}</div>}
        <div id="kurum-sol-menu" className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 py-px">
            <OrgNav collapsed={collapsed} />
          </div>
          {!collapsed && (
            <div className="flex flex-col gap-1.5 border-t border-rule px-2 pt-2.5 text-[13px]">
              {user.staff && <Link href="/ogretmen" className="font-semibold text-brand-700">Derslerim</Link>}
              {support && (
                <div className="flex items-center gap-2.5 text-[14px] font-semibold text-graphite">
                  <LifeBuoy aria-hidden="true" size={17} strokeWidth={1.75} className="shrink-0 text-lead" />
                  {support}
                </div>
              )}
              {/* Sağdaki simgenin kutusu 32 px, çizimi 16 px: -mr-2 ile çizim metin kenarına hizalanır */}
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-lead" title={who}>{who}</span>
                <ThemeToggle className="-my-1.5 -mr-2 shrink-0" />
              </div>
              <div className="flex items-center justify-between gap-3">
                <form action="/api/auth/logout" method="post">
                  <button className="inline-flex items-center gap-2.5 font-semibold text-graphite hover:text-ink">
                    <LogOut aria-hidden="true" size={17} strokeWidth={1.75} className="shrink-0 text-lead" />
                    Çıkış
                  </button>
                </form>
                {!user.staff && <LogoutAllButton className="whitespace-nowrap" />}
              </div>
            </div>
          )}
        </div>
      </aside>
      <div className="min-w-0 px-4 py-4 sm:px-6 xl:py-5 print:p-0">
        <div className="nav-dim mx-auto max-w-[1180px]">{children}</div>
      </div>
    </div>
  );
}
