import { openTicketCount } from "@/modules/support/server";
import { Tabs } from "@/shared/ui/kurum";

/** Yönetim panelinin sekmeleri: kurumlar ve hesaplar | kullanım | destek talepleri (yanıt bekleyen sayısıyla) | optik arşivi. */
export default async function AdminTabs({ active }: { active: "institutions" | "usage" | "support" | "omr" }) {
  const open = await openTicketCount();
  return (
    <Tabs
      active={active}
      tabs={[
        { key: "institutions", href: "/admin", label: "Kurumlar ve hesaplar" },
        { key: "usage", href: "/admin/kullanim", label: "Kullanım" },
        { key: "support", href: "/admin/destek", label: open ? `Destek talepleri (${open})` : "Destek talepleri" },
        { key: "omr", href: "/admin/optik-arsiv", label: "Optik arşivi" },
      ]}
    />
  );
}
