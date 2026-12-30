import Link from "next/link";
import { hasCapability, institutionName, requireStaff } from "@/modules/identity/server";
import { AnswerRow } from "@/shared/ui/Logo";
import HelpButton from "@/shared/ui/HelpButton";
import ThemeToggle from "@/shared/ui/ThemeToggle";
import TeacherNav from "./TeacherNav";

/** Öğretmen ekranı çerçevesi (yalnız öğretmen; etüt mesulü kurum panelini kullanır): telefona göre dar sütun, üstte kim olduğu ve çıkış. */
export default async function OgretmenLayout({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  const [org, memorization, termComments] = await Promise.all([
    institutionName(me.ownerId),
    hasCapability(me.ownerId, "memorization"),
    hasCapability(me.ownerId, "parentReports"),
  ]);
  return (
    <div className="min-h-screen bg-surface">
      <header className="no-print sticky top-0 z-10 border-b border-rule bg-surface">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-2.5">
          <Link href="/ogretmen" className="flex items-center gap-2 text-graphite">
            <AnswerRow size={8} className="text-brand-600" />
          </Link>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate font-semibold">{me.name}</div>
            <div className="truncate text-[12.5px] text-lead">Öğretmen · {org}</div>
          </div>
          <HelpButton variant="icon" shortcut searchHint={false} />
          <ThemeToggle />
          <form action="/api/auth/logout" method="post">
            <button className="px-1 text-[13px] font-semibold text-lead hover:text-graphite">Çıkış</button>
          </form>
        </div>
      </header>
      <div className="no-print"><TeacherNav memorization={memorization} termComments={termComments} /></div>
      <main className="nav-dim mx-auto max-w-2xl px-3 py-3 sm:px-4 print:max-w-none print:p-0">{children}</main>
    </div>
  );
}
