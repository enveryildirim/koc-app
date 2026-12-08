import { openTicketCount } from "@/modules/support/server";
import { Tabs } from "@/shared/ui/kurum";

/** Yönetim panelinin sekmeleri: kurumlar ve hesaplar | destek talepleri (yanıt bekleyen sayısıyla). */
export default async function AdminTabs({ active }: { active: "institutions" | "support" }) {
  const open = await openTicketCount();
  return (
    <Tabs
      active={active}
      tabs={[
        { key: "institutions", href: "/admin", label: "Kurumlar ve hesaplar" },
        { key: "support", href: "/admin/destek", label: open ? `Destek talepleri (${open})` : "Destek talepleri" },
      ]}
    />
  );
}
