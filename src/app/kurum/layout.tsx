import OrgShell from "@/shared/ui/OrgShell";
import { BarTools, SidebarTools } from "@/app/kurum/_ui/ShellTools";
import { getSession, requireUser } from "@/modules/identity/server";
import { InstitutionMenu } from "@/modules/identity/ui/InstitutionSwitcher";
import { unreadForRequester } from "@/modules/support/server";
import SupportLink from "@/modules/support/ui/SupportLink";
import packageInfo from "../../../package.json";

export default async function OrgLayout({ children }: { children: React.ReactNode }) {
  const [user, session] = await Promise.all([requireUser(), getSession()]);
  const switcher = session && session.institutions.length > 1 ? (
    <InstitutionMenu institutions={session.institutions} activeId={session.active?.id ?? null} fromPanel />
  ) : undefined;
  // Destek talebi hesapla açılır; kişisel giriş linkiyle gelen etüt mesulü görmez
  const support = session?.account && session.active ? <SupportLink count={await unreadForRequester()} /> : undefined;
  const shellUser = { name: user.name, email: user.email, staff: user.staff ? { name: user.staff.name } : null, manager: user.manager, account: !!session?.account };
  return <OrgShell user={shellUser} version={packageInfo.version} add={<SidebarTools manager={user.manager} />} addCompact={<BarTools manager={user.manager} />} switcher={switcher} support={support}>{children}</OrgShell>;
}
