import Link from "next/link";
import OrgNav, { OrgMobileBar } from "./OrgNav";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";
import { LogoutAllButton } from "./LogoutAllButton";

/**
 * Kurum panelinin çerçevesi: solda gruplu kenar çubuğu, sağda sayfa. 1280 pikselden dar ekranda (telefon, tablet, küçük dizüstü)
 * kenar çubuğu yerine menü düğmesiyle açılıp kapanan üst çubuk gelir; içerik alanı daralmaz.
 * /kurum düzeni kullanır; kullanıcıyı çağıran düzen verir.
 */
type ShellUser = { name: string; email: string; staff?: { name: string } | null };

/** `add` / `addCompact`: kenar çubuğu ve telefon üst çubuğundaki araçlar (arama); düzen verir. */
export default function OrgShell({ user, children, add, addCompact, switcher }: { user: ShellUser; children: React.ReactNode; add?: React.ReactNode; addCompact?: React.ReactNode; switcher?: React.ReactNode }) {
  // Etüt mesulü kendi adıyla görünür ve kendi ders ekranına geçebilir
  const who = user.staff ? `${user.staff.name} · etüt mesulü` : user.email;
  return (
    <div className="xl:grid xl:min-h-screen xl:grid-cols-[208px_1fr] print:block">
      <OrgMobileBar org={user.name} email={who} add={addCompact} switcher={switcher} account={!user.staff} />
      <aside className="no-print hidden border-r border-rule bg-sidebar px-3 py-3 xl:sticky xl:top-0 xl:flex xl:h-screen xl:flex-col xl:gap-3">
        <Link href="/kurum" className="block px-2">
          <Logo sub={user.name} />
        </Link>
        {switcher && <div className="px-1">{switcher}</div>}
        {add && <div className="px-1">{add}</div>}
        <div className="flex-1 overflow-y-auto">
          <OrgNav />
        </div>
        {/* Kim (kesilmeden, gerekirse iki satır) ve altında tema + çıkış */}
        <div className="border-t border-rule px-2 pt-2 text-[13px]">
          {user.staff && <Link href="/ogretmen" className="block font-semibold text-brand-700">Derslerim</Link>}
          <div className="leading-snug break-all text-lead">{who}</div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <ThemeToggle className="-my-1 -ml-1 shrink-0" />
            <form action="/api/auth/logout" method="post">
              <button className="shrink-0 font-semibold text-graphite hover:text-ink">Çıkış</button>
            </form>
          </div>
          {!user.staff && <LogoutAllButton className="mt-1" />}
        </div>
      </aside>
      <div className="min-w-0 px-4 py-4 sm:px-6 xl:py-5 print:p-0">
        <div className="nav-dim mx-auto max-w-[1180px]">{children}</div>
      </div>
    </div>
  );
}
