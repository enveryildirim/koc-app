import OrgShell from "@/shared/ui/OrgShell";
import { BarTools, SidebarTools } from "@/app/kurum/_ui/ShellTools";
import { getSession, requireUser } from "@/modules/identity/server";
import InstitutionSwitcher from "@/modules/identity/ui/InstitutionSwitcher";

export default async function OrgLayout({ children }: { children: React.ReactNode }) {
  const [user, session] = await Promise.all([requireUser(), getSession()]);
  const switcher = session && session.institutions.length > 1 ? (
    <InstitutionSwitcher institutions={session.institutions} activeId={session.active?.id ?? null} fromPanel />
  ) : undefined;
  return <OrgShell user={user} add={<SidebarTools />} addCompact={<BarTools />} switcher={switcher}>{children}</OrgShell>;
}
