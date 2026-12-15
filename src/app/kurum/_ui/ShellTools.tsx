import HelpButton from "@/shared/ui/HelpButton";
import type { NavGroup } from "@/shared/ui/OrgNav";
import type { HelpNote } from "@/app/kurum/_turler/deneyim";
import Search from "./Search";

/**
 * Kenar çubuğunun üstü: arama (⌘K) ve sayfa yardımı (?). Hızlı "+ Ekle" düğmesi kaldırıldı (sınıf / öğretmen / ders
 * nadiren eklenir; Yönetim sayfalarında formları var). Geri gerekirse: commit 2dc619c, QuickAdd.tsx.
 */
export function SidebarTools({ nav, manager, help }: { nav: NavGroup[]; manager: boolean; help: HelpNote[] }) {
  return (
    <div className="flex flex-col gap-1.5 group-data-[collapsed=true]/sidebar:items-center">
      <Search nav={nav} manager={manager} />
      <HelpButton variant="sidebar" shortcut notes={help} />
    </div>
  );
}

/** Telefon üst çubuğu: arama ve yardım simgeleri. */
export function BarTools({ nav, manager, help }: { nav: NavGroup[]; manager: boolean; help: HelpNote[] }) {
  return (
    <span className="flex items-center">
      <Search nav={nav} compact manager={manager} />
      <HelpButton variant="icon" notes={help} />
    </span>
  );
}
