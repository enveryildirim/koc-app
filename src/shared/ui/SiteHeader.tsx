import Link from "next/link";
import { getSession } from "@/modules/identity/server";
import { openTicketCount, unreadForRequester } from "@/modules/support/server";
import SupportLink from "@/modules/support/ui/SupportLink";
import { AnswerRow } from "./Logo";
import ThemeToggle from "./ThemeToggle";

export default async function SiteHeader() {
  const session = await getSession();
  // Destek: kurumda etkin hesaba okunmamış yanıt sayısı, platform yöneticisine yanıt bekleyen talep sayısı
  const [unread, open] = await Promise.all([
    session?.account && session.active ? unreadForRequester() : null,
    session?.admin ? openTicketCount() : 0,
  ]);
  return (
    <header className="no-print sticky top-0 z-20 border-b border-rule bg-paper/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-3">
          <AnswerRow />
          <span className="hidden font-display text-xl font-semibold [font-stretch:80%] min-[400px]:inline">DersTakip</span>
        </Link>
        <nav className="flex items-center gap-2 text-sm">
          <ThemeToggle />
          {session ? (
            <>
              {session.admin && (
                <Link href="/admin" className="btn whitespace-nowrap" aria-label={open ? `Yönetim, ${open} yanıt bekleyen destek talebi` : undefined}>
                  Yönetim
                  {open > 0 && <span className="num ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[11px] leading-5 font-semibold text-white">{open}</span>}
                </Link>
              )}
              {unread !== null && <SupportLink count={unread} className="btn whitespace-nowrap" />}
              {/* Kişisel linkle giren öğretmen ve etüt mesulü soru havuzunu kullanmaz */}
              {session.active?.role !== "OWNER" && session.active?.role !== "MENTOR" && !session.staff && (
                <Link href="/sorular" className="btn-secondary whitespace-nowrap">Soru havuzu</Link>
              )}
              {(session.active?.role === "OWNER" || session.active?.role === "MENTOR" || session.staff) && <Link href={session.staff?.role === "TEACHER" ? "/ogretmen" : "/kurum"} className="btn whitespace-nowrap">Panel</Link>}
              <form action="/api/auth/logout" method="post">
                <button className="btn whitespace-nowrap text-lead hover:text-graphite">Çıkış</button>
              </form>
            </>
          ) : (
            <Link href="/giris" className="btn whitespace-nowrap text-graphite hover:bg-surface">Giriş yap</Link>
          )}
        </nav>
      </div>
    </header>
  );
}
