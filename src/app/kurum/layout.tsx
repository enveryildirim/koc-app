import KurumShell from "@/shared/ui/KurumShell";
import { BarTools, SidebarTools } from "@/app/kurum/_ui/ShellTools";
import { getSession, requireUser } from "@/modules/identity/server";
import InstitutionSwitcher from "@/modules/identity/ui/InstitutionSwitcher";

export default async function KurumLayout({ children }: { children: React.ReactNode }) {
  const [user, session] = await Promise.all([requireUser(), getSession()]);
  const switcher = session && session.institutions.length > 1 ? (
    <InstitutionSwitcher institutions={session.institutions} activeId={session.active?.id ?? null} fromPanel />
  ) : undefined;
  return <KurumShell user={user} add={<SidebarTools />} addCompact={<BarTools />} switcher={switcher}>{children}</KurumShell>;
}
