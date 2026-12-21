"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LifeBuoy } from "lucide-react";
import OrgNav, { OrgMobileBar, type NavGroup } from "./OrgNav";
import Logo from "./Logo";
import AccountMenu from "./AccountMenu";
import { sourceUrl } from "@/shared/source-code";

/**
 * Kurum panelinin çerçevesi: solda gruplu kenar çubuğu, sağda sayfa. 1024 pikselden dar ekranda
 * kenar çubuğu yerine menü düğmesiyle açılıp kapanan üst çubuk gelir.
 * /kurum düzeni kullanır; kullanıcıyı çağıran düzen verir.
 */
/** `manager`: kurum yöneticisi (yönetim sayfaları görünür). `account`: hesapla girdi (bütün oturumlardan çıkış, destek). */
type ShellUser = { name: string; email: string; staff?: { name: string } | null; manager: boolean; account: boolean };
const SIDEBAR_KEY = "kurum-sidebar-collapsed";

/**
 * `add` / `addCompact`: kenar çubuğu ve telefon üst çubuğundaki araçlar (arama); düzen verir.
 * `support`: menünün altındaki destek bağlantısı (hesapla girenlere; düzen verir).
 * `nav`: menü grupları (birimin türüne göre düzen verir). `user.name`: başlıkta görünen ad ("Örnek Kurum · Açık lise").
 */
export default function OrgShell({ user, nav, version, children, add, addCompact, switcher, support }: { user: ShellUser; nav: NavGroup[]; version: string; children: React.ReactNode; add?: React.ReactNode; addCompact?: React.ReactNode; switcher?: React.ReactNode; support?: React.ReactNode }) {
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
      <OrgMobileBar nav={nav} org={user.name} email={who} version={version} add={addCompact} switcher={switcher} support={support} account={user.account} manager={user.manager} />
      <aside
        data-collapsed={collapsed}
        className={`group/sidebar no-print hidden border-r border-rule bg-sidebar py-3 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:gap-3 ${collapsed ? "w-16 px-2" : "w-60 px-3"}`}
      >
        {/* Başlık: logo ve altında kurum adı (birden çok kurum varsa kurum menüsü). Bütün satırlar aynı sol hizada:
            kutunun 8 px iç boşluğu + ikon/yazı başlangıcı (menü maddeleriyle aynı). */}
        <div className={`flex items-start ${collapsed ? "justify-center" : "justify-between gap-1"}`}>
          {!collapsed && (
            <Link href="/kurum" className="min-w-0 rounded-md px-2 pt-1" title="Özet">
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
        {/* Kurum menüsü kendi satırında, kenar çubuğunun tam genişliğinde */}
        {!collapsed && switcher && <div className="-mt-2">{switcher}</div>}
        {add && <div className={collapsed ? "flex justify-center" : ""}>{add}</div>}
        <div id="kurum-sol-menu" className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pt-1 pb-px">
            <OrgNav nav={nav} collapsed={collapsed} manager={user.manager} />
          </div>
          {!collapsed && (
            <div className="flex flex-col gap-1 border-t border-rule pt-2 text-[13px]">
              {support && (
                <div className="flex h-[30px] items-center gap-2.5 px-2 text-[14px] font-semibold text-graphite">
                  <LifeBuoy aria-hidden="true" size={17} strokeWidth={1.75} className="shrink-0 text-lead" />
                  {support}
                </div>
              )}
              <AccountMenu who={who} logoutAll={user.account} />
              <p className="px-2 text-xs text-lead">v{version} · <a href={sourceUrl(version)} target="_blank" rel="noreferrer" className="underline-offset-2 hover:text-graphite hover:underline">Kaynak kodu</a></p>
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
